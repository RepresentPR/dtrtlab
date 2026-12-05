// Library homepage (Evoir lessons, Dec 5, 2026): honest "New" marks, latest-entry bar, "Tap one" picture path.
// Static checks always run. The browser checks skip when Playwright is missing (CI sets FIX7_REQUIRE_BROWSER=1).
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const root = path.join(__dirname, '..');
const { isNew, run, DAYS } = require('../js/library-new.js');

const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const PAGES = [['en', 'index.html'], ['es', 'index.es.html']];

let playwright = null;
for (const id of ['playwright', 'playwright-core', '/home/box/dtrt-work/tools-pw/node_modules/playwright', '/home/box/dtrt-work/tools-pw/node_modules/playwright-core']) {
  try { playwright = require(id); break; } catch {}
}

function firstEntry(html) {
  const m = /<li class="j-entry"><time datetime="([\d-]+)">([^<]+)<\/time><h3>([^<]+)<\/h3>.*?<a class="j-go" href="([^"]+)"/.exec(html);
  assert.ok(m, 'first journal entry found');
  return { iso: m[1], date: m[2], title: m[3], href: m[4] };
}

test('isNew: only dated entries within 14 days, never future or undated', () => {
  const now = new Date(2026, 11, 10, 15, 0, 0);
  assert.equal(DAYS, 14);
  assert.equal(isNew('2026-12-10', now), true);
  assert.equal(isNew('2026-12-05', now), true);
  assert.equal(isNew('2026-11-26', now), true);
  assert.equal(isNew('2026-11-25', now), false);
  assert.equal(isNew('2026-12-11', now), false, 'a future date is not new');
  assert.equal(isNew('', now), false);
  assert.equal(isNew(null, now), false);
  assert.equal(isNew('Dec 5', now), false);
  assert.equal(isNew('2026-12-05', new Date(NaN)), false);
});

test('run(): marks only fresh entries and shows the bar mark only when the newest entry is fresh', () => {
  function el(tag) {
    const e = { tag, className: '', textContent: '', hidden: true, children: [], parentNode: null, attrs: {} };
    e.getAttribute = (k) => e.attrs[k];
    e.querySelector = (sel) => e.children.find((c) => '.' + c.className === sel) || null;
    e.insertBefore = (n) => { n.parentNode = e; e.children.push(n); };
    return e;
  }
  function build(lang, dates) {
    const bar = el('a'); bar.attrs['data-latest'] = dates[0];
    const pill = el('span'); pill.className = 'new'; bar.children.push(pill);
    const items = dates.map((d) => { const li = el('li'); const time = el('time'); time.attrs.datetime = d; time.parentNode = li; li.children.push(time); return { li, time }; });
    const doc = {
      documentElement: { lang },
      createElement: el,
      querySelector: (s) => (s === 'a.latest[data-latest]' ? bar : null),
      querySelectorAll: () => items.map((i) => i.time)
    };
    return { doc, bar, pill, items };
  }
  const fresh = build('en', ['2026-12-05', '2026-11-01']);
  run(fresh.doc, new Date(2026, 11, 8));
  assert.equal(fresh.pill.hidden, false);
  assert.equal(fresh.pill.textContent, 'New');
  assert.ok(fresh.items[0].li.children.some((c) => c.className === 'new'), 'fresh entry gets a mark');
  assert.ok(!fresh.items[1].li.children.some((c) => c.className === 'new'), 'old entry gets none');

  const stale = build('es', ['2026-12-05', '2026-11-01']);
  run(stale.doc, new Date(2027, 0, 20));
  assert.equal(stale.pill.hidden, true, 'a month later nothing is marked');
  assert.ok(!stale.items[0].li.children.some((c) => c.className === 'new'));

  const es = build('es-PR', ['2026-12-05']);
  run(es.doc, new Date(2026, 11, 6));
  assert.equal(es.pill.textContent, 'Nuevo');
});

for (const [lang, file] of PAGES) {
  test(`${file}: latest bar is the real newest journal entry (title, date, link); the New mark ships hidden`, () => {
    const html = read(file);
    const first = firstEntry(html);
    const bar = /<a class="latest" href="([^"]+)" data-latest="([\d-]+)"[^>]*><span class="new" hidden><\/span><span class="latest-t">([^<]+)<\/span><\/a>/.exec(html);
    assert.ok(bar, 'latest bar present with a hidden, empty New mark');
    assert.equal(bar[1], first.href, 'bar links to the newest entry');
    assert.equal(bar[2], first.iso, 'bar date is the newest entry date');
    assert.ok(bar[3].includes(first.title), 'bar names the newest entry');
    const shortDate = first.date.replace(/,? \d{4}$/, '').replace(/ \d{4}$/, '');
    assert.ok(bar[3].includes(shortDate), `bar shows the entry day (${shortDate})`);
    const dates = [...html.matchAll(/<li class="j-entry"><time datetime="([\d-]+)"/g)].map((m) => m[1]);
    assert.deepEqual([...dates].sort().reverse(), dates, 'journal is newest first');
    assert.ok(/<script defer src="\/js\/library-new\.js\?v=[\w]+"><\/script>/.test(html), 'library-new.js is loaded');
  });

  test(`${file}: first screen is one picture, one line, one button`, () => {
    const html = read(file);
    const poster = html.slice(html.indexOf('<section class="poster"'), html.indexOf('</section>', html.indexOf('<section class="poster"')));
    assert.equal((poster.match(/<img /g) || []).length, 1, 'one picture');
    assert.equal((poster.match(/<p class="lead">/g) || []).length, 1, 'one line');
    assert.equal((poster.match(/<div class="cta">(?:<a [^>]+>[^<]+<\/a>)<\/div>/g) || []).length, 1, 'one button');
    assert.equal((poster.match(/<div class="cta">.*?<\/div>/s)[0].match(/<a /g) || []).length, 1, 'exactly one link in the button row');
    assert.ok(poster.includes('/img/ian/hero-ian.jpg'), 'uses the existing hero photo');
    const lead = /<p class="lead">([^<]+)<\/p>/.exec(poster)[1];
    assert.ok(lead.split(/\s+/).length <= 6, 'the line is short');
  });

  test(`${file}: "Tap one" picture path uses existing photos, real links, and no counts, scarcity or proof`, () => {
    const html = read(file);
    const sec = html.slice(html.indexOf('<section class="rooms"'), html.indexOf('</section>', html.indexOf('<section class="rooms"')));
    const tiles = [...sec.matchAll(/<li class="st st-(\w+)"><a href="([^"]+)"><img src="([^"?]+)(?:\?[^"]*)?"[^>]*alt="[^"]*"[^>]*><span class="st-lab">([^<]+)<\/span>/g)];
    assert.equal(tiles.length, 4, 'four picture tiles');
    for (const [, , href, img, label] of tiles) {
      assert.ok(fs.existsSync(path.join(root, img)), `photo exists: ${img}`);
      assert.ok(label.length <= 10, 'one short word');
      if (href.startsWith('/')) {
        const p = href.split(/[?#]/)[0];
        assert.ok(fs.existsSync(path.join(root, p.replace(/\/$/, '/index.html'))) || fs.existsSync(path.join(root, p.replace(/^\//, ''))), `link target exists: ${href}`);
      } else {
        const id = href.slice(1);
        assert.ok(html.includes(`id="${id}"`), `anchor exists: ${href}`);
      }
    }
    for (const [, , , img] of tiles) assert.ok(/^\/img\/(ian|books|walk)\//.test(img), 'only existing site photos');
    const copy = sec.replace(/<[^>]+>/g, ' ');
    assert.ok(!/\b(only|left|hurry|limited|selling fast|viewing|watching|people are|solo|quedan|últimos|apúrate)\b/i.test(copy), 'no scarcity or live-count wording');
    assert.ok(!/\d+\s*(people|visitors|personas|visitantes)/i.test(copy), 'no invented counts');
  });

  test(`${file}: the four Tap-one tile photos have meaningful alt text`, () => {
    const html = read(file);
    const tiles = [...html.matchAll(/<li class="st st-(\w+)"><a href="[^"]*"><img [^>]*alt="([^"]*)"/g)];
    assert.equal(tiles.length, 4, 'four picture tiles');
    for (const [, name, alt] of tiles) {
      assert.ok(alt && alt.trim().length > 8, `${name} alt is more than a label`);
    }
    if (lang === 'en') {
      assert.ok(tiles.some(([, n, a]) => n === 'journal' && /Ian/.test(a)));
      assert.ok(tiles.some(([, n, a]) => n === 'books' && /radio/i.test(a)));
      assert.ok(tiles.some(([, n, a]) => n === 'gallery' && /homepage|Taller/i.test(a)));
      assert.ok(tiles.some(([, n, a]) => n === 'share' && /Ian/.test(a)));
    } else {
      assert.ok(tiles.some(([, n, a]) => n === 'journal' && /Ian/.test(a)));
      assert.ok(tiles.some(([, n, a]) => n === 'books' && /radio/i.test(a)));
      assert.ok(tiles.some(([, n, a]) => n === 'gallery' && /dtrtlab|Taller/i.test(a)));
      assert.ok(tiles.some(([, n, a]) => n === 'share' && /Ian/.test(a)));
    }
  });

  test(`${file}: no inline styles and no personal location in the new copy`, () => {
    const html = read(file);
    assert.ok(!/ style="/.test(html), 'CSP: no inline style attributes');
    const fresh = [html.match(/<a class="latest".*?<\/a>/s)[0], html.match(/<section class="rooms".*?<\/section>/s)[0], html.match(/<section class="poster".*?<\/section>/s)[0]].join(' ').replace(/<[^>]+>/g, ' ');
    assert.ok(!/puerto rico|\bPR\b|dmv|\bdc\b|clinton|somd|caliber|hospital/i.test(fresh), 'no personal location or private terms');
  });
}

test('library.css: new pieces honor reduced motion and the New mark stays hidden when empty', () => {
  const css = read('css/library.css');
  assert.ok(/\.new\[hidden\]\{display:none\}/.test(css));
  const rm = css.split('@media (prefers-reduced-motion:reduce){').slice(1).join('\n');
  assert.ok(/\.st a\{transition:none\}/.test(rm), 'tile transition off');
  assert.ok(/\.st a:hover[^}]*transform:none/.test(rm), 'tile hover motion off');
  assert.ok(/@keyframes latest-new-glow/.test(css), 'NEW pill glow is in the stylesheet');
  assert.ok(/\.lib \.latest \.new\{[^}]*animation:\s*none/.test(rm), 'NEW pill glow is off when motion is reduced');
});

test('browser: New mark appears only near the entry date, at 390, EN and ES, with reduced motion', async (t) => {
  if (!playwright) { if (process.env.FIX7_REQUIRE_BROWSER === '1') assert.fail('Playwright required'); t.skip('playwright not installed'); return; }
  const { stage } = require('./stage-site.cjs');
  const { start } = require('./fix7/server.cjs');
  const staged = fs.mkdtempSync(path.join(os.tmpdir(), 'dtrt-new-'));
  let browser, server;
  try {
    stage(staged);
    browser = await playwright.chromium.launch();
    const started = await start(staged);
    server = started.server;
    const problems = [];
    const clockAt = (iso) => `(()=>{const R=Date,T=new R('${iso}').getTime();class D extends R{constructor(...a){a.length?super(...a):super(T)}static now(){return T}}window.Date=D})()`;
    for (const [pagePath, word] of [['/', 'New'], ['/es/', 'Nuevo']]) {
      for (const [when, expectMark] of [['2026-12-08T12:00:00', true], ['2027-02-01T12:00:00', false]]) {
        const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
        const page = await ctx.newPage();
        await page.addInitScript(clockAt(when));
        const errs = [];
        page.on('pageerror', (e) => errs.push(String(e)));
        await page.goto(started.origin + pagePath, { waitUntil: 'networkidle' });
        const r = await page.evaluate(() => {
          const bar = document.querySelector('a.latest .new');
          const barBox = bar && bar.getBoundingClientRect();
          return {
            barShown: !!bar && !bar.hidden && barBox.width > 0,
            barText: bar ? bar.textContent : null,
            marks: document.querySelectorAll('.j-entry .new').length,
            over: document.documentElement.scrollWidth - innerWidth,
            ctaLinks: document.querySelectorAll('.poster .cta a').length,
            ctaVisible: (() => { const a = document.querySelector('.poster .cta a'); const b = a.getBoundingClientRect(); const d = document.querySelector('nav.dock').getBoundingClientRect(); return !document.body.classList.contains('dock-away') && b.bottom <= d.top + 1 && b.top >= 0; })(),
            tiles: document.querySelectorAll('.st-grid .st').length
          };
        });
        if (r.barShown !== expectMark) problems.push(`${pagePath} @${when}: bar mark shown=${r.barShown}, want ${expectMark}`);
        if (expectMark && r.barText !== word) problems.push(`${pagePath}: bar word ${r.barText}`);
        if ((r.marks > 0) !== expectMark) problems.push(`${pagePath} @${when}: ${r.marks} entry marks, want ${expectMark ? '>0' : 0}`);
        if (r.over > 0) problems.push(`${pagePath}: horizontal overflow ${r.over}px`);
        if (r.ctaLinks !== 1) problems.push(`${pagePath}: ${r.ctaLinks} first-screen buttons`);
        if (!r.ctaVisible) problems.push(`${pagePath}: the Start button is not fully above the visible dock at 390`);
        if (r.tiles !== 4) problems.push(`${pagePath}: ${r.tiles} picture tiles`);
        if (errs.length) problems.push(`${pagePath}: page errors ${errs.join('|')}`);
        await ctx.close();
      }
    }
    assert.deepEqual(problems, [], problems.join('\n'));
  } finally {
    const guard = (p) => Promise.race([p, new Promise((ok) => setTimeout(ok, 5000).unref())]);
    if (browser) await guard(browser.close());
    try { server && server.closeAllConnections?.(); } catch {}
    try { server && server.close(); } catch {}
    fs.rmSync(staged, { recursive: true, force: true });
  }
});


test('browser: homepage has no horizontal overflow at 360, 390 and 1440, EN and ES', async (t) => {
  if (!playwright) {
    if (process.env.FIX7_REQUIRE_BROWSER === '1') assert.fail('Playwright/Chromium not available but FIX7_REQUIRE_BROWSER=1');
    t.skip('playwright not installed (CI sets FIX7_REQUIRE_BROWSER=1)');
    return;
  }
  const { stage } = require('./stage-site.cjs');
  const { start } = require('./fix7/server.cjs');
  const staged = fs.mkdtempSync(path.join(os.tmpdir(), 'dtrt-over-'));
  let browser, server;
  try {
    stage(staged);
    browser = await playwright.chromium.launch();
    const started = await start(staged);
    server = started.server;
    const problems = [];
    for (const pagePath of ['/', '/es/']) {
      for (const [width, height] of [[360, 844], [390, 844], [1440, 900]]) {
        const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 });
        const page = await ctx.newPage();
        await page.goto(started.origin + pagePath, { waitUntil: 'networkidle' });
        await page.evaluate(() => document.fonts && document.fonts.ready);
        const r = await page.evaluate(() => ({
          sw: document.documentElement.scrollWidth,
          vw: innerWidth
        }));
        if (r.sw > r.vw) problems.push(`${pagePath} @${width}: scrollWidth ${r.sw} > innerWidth ${r.vw} (${r.sw - r.vw}px overflow)`);
        await ctx.close();
      }
    }
    assert.deepEqual(problems, [], problems.join('\n'));
  } finally {
    const guard = (p) => Promise.race([p, new Promise((ok) => setTimeout(ok, 5000).unref())]);
    if (browser) await guard(browser.close());
    try { server && server.closeAllConnections?.(); } catch {}
    try { server && server.close(); } catch {}
    fs.rmSync(staged, { recursive: true, force: true });
  }
});

test('browser: Investigación stays one word in the Más cuartos tile at 360 and 390, with no overflow', async (t) => {
  if (!playwright) {
    if (process.env.FIX7_REQUIRE_BROWSER === '1') assert.fail('Playwright/Chromium not available but FIX7_REQUIRE_BROWSER=1');
    t.skip('playwright not installed (CI sets FIX7_REQUIRE_BROWSER=1)');
    return;
  }
  const { stage } = require('./stage-site.cjs');
  const { start } = require('./fix7/server.cjs');
  const staged = fs.mkdtempSync(path.join(os.tmpdir(), 'dtrt-word-'));
  let browser, server;
  try {
    stage(staged);
    browser = await playwright.chromium.launch();
    const started = await start(staged);
    server = started.server;
    const problems = [];
    for (const width of [360, 390]) {
      const ctx = await browser.newContext({ viewport: { width, height: 844 }, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      await page.goto(started.origin + '/es/', { waitUntil: 'networkidle' });
      await page.evaluate(() => document.fonts && document.fonts.ready);
      const r = await page.evaluate(() => {
        const lab = document.querySelector('.rm-more .rm-research .rm-lab');
        if (!lab) return { missing: true };
        const text = (lab.textContent || '').replace(/\s+/g, ' ').trim();
        const lines = [];
        if (lab.firstChild && lab.firstChild.nodeType === 3) {
          const range = document.createRange();
          let cur = '', lastTop = null;
          for (let i = 0; i < text.length; i++) {
            range.setStart(lab.firstChild, i);
            range.setEnd(lab.firstChild, i + 1);
            const box = range.getBoundingClientRect();
            if (lastTop !== null && Math.abs(box.top - lastTop) > 2) {
              lines.push(cur);
              cur = '';
            }
            cur += text[i];
            lastTop = box.top;
          }
          if (cur) lines.push(cur);
        } else {
          lines.push(text);
        }
        return {
          text,
          lines,
          over: lab.scrollWidth - lab.clientWidth,
          pageOver: document.documentElement.scrollWidth - innerWidth
        };
      });
      if (r.missing) problems.push(`/es/ @${width}: Investigación label missing`);
      else {
        if (r.text !== 'Investigación') problems.push(`/es/ @${width}: label is ${r.text}`);
        if (r.lines.length !== 1) problems.push(`/es/ @${width}: mid-word break ${JSON.stringify(r.lines)}`);
        if (r.over > 0) problems.push(`/es/ @${width}: label overflow ${r.over}px`);
        if (width >= 390 && r.pageOver > 0) problems.push(`/es/ @${width}: page overflow ${r.pageOver}px`);
      }
      await ctx.close();
    }
    assert.deepEqual(problems, [], problems.join('\n'));
  } finally {
    const guard = (p) => Promise.race([p, new Promise((ok) => setTimeout(ok, 5000).unref())]);
    if (browser) await guard(browser.close());
    try { server && server.closeAllConnections?.(); } catch {}
    try { server && server.close(); } catch {}
    fs.rmSync(staged, { recursive: true, force: true });
  }
});

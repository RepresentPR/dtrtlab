// Library homepage: the Instagram/Shop dock must not cover a link, any 988
// copy, a New/Nuevo pill, or another badge at 390, at any scroll position.
// Skips when Playwright is missing (same pattern as fix7-browser.test.cjs;
// CI does not require the browser).
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { stage } = require('./stage-site.cjs');
const { start } = require('./fix7/server.cjs');

let playwright = null;
const PW_PATHS = [
  'playwright',
  'playwright-core',
  '/home/box/dtrt-work/tools-pw/node_modules/playwright',
  '/home/box/dtrt-work/tools-pw/node_modules/playwright-core'
];
for (const id of PW_PATHS) {
  try { playwright = require(id); break; } catch {}
}
const REQUIRE = process.env.FIX7_REQUIRE_BROWSER === '1';

function needBrowser(t) {
  if (playwright) return true;
  if (REQUIRE) assert.fail('Playwright/Chromium not available but FIX7_REQUIRE_BROWSER=1');
  t.skip('playwright not installed (CI sets FIX7_REQUIRE_BROWSER=1)');
  return false;
}

const inPage = () => {
  const vw = innerWidth, vh = innerHeight;
  const dock = document.querySelector('nav.dock');
  const dockRect = dock ? dock.getBoundingClientRect() : null;
  const dockAway = document.body.classList.contains('dock-away');
  const dockHidden = !dock || dockAway || (() => {
    const cs = getComputedStyle(dock);
    return cs.visibility === 'hidden' || cs.display === 'none' || +cs.opacity === 0 || dock.inert === true;
  })();
  const hits = [];
  const crisis = [];
  const sel = 'a[href], button, [role="button"], .new, .rm-st, .j-entry time';
  for (const el of document.querySelectorAll(sel)) {
    if (dock && dock.contains(el)) continue;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2 || r.bottom < 1 || r.top > vh - 1 || r.right < 1 || r.left > vw - 1) continue;
    const x = Math.min(vw - 2, Math.max(1, (r.left + r.right) / 2));
    const y = Math.min(vh - 2, Math.max(1, (r.top + r.bottom) / 2));
    const top = document.elementFromPoint(x, y);
    const covered = !!(dock && top && dock.contains(top) && !el.contains(top));
    const text = (el.innerText || el.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 60);
    const href = el.getAttribute('href') || '';
    const rec = { tag: el.tagName, href, text, covered, x: Math.round(x), y: Math.round(y) };
    if (/988|findahelpline/i.test(text + href + (el.closest('#dtrt-crisis-root, .dtrt-crisis-field, .dtrt-crisis-line') ? ' 988' : ''))) {
      crisis.push(rec);
    }
    if (covered) hits.push(rec);
  }
  return {
    scrollY: Math.round(window.scrollY),
    dockAway,
    dockHidden,
    dockTop: dockRect ? Math.round(dockRect.top) : null,
    crisis,
    hits
  };
};

test('library homepage: no 988 copy, link, New pill or badge is covered by the Instagram/Shop dock at 390, across scroll positions (EN and ES)', async (t) => {
  if (!needBrowser(t)) return;
  const staged = fs.mkdtempSync(path.join(os.tmpdir(), 'dtrt-dock-'));
  let browser, server;
  try {
    stage(staged);
    browser = await playwright.chromium.launch();
    const started = await start(staged);
    server = started.server;
    const local = started.origin;
    const problems = [];
    let saw988 = 0;
    for (const pagePath of ['/', '/es/']) {
      const ctx = await browser.newContext({
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 1,
        reducedMotion: 'reduce'
      });
      const page = await ctx.newPage();
      await page.goto(local + pagePath, { waitUntil: 'networkidle' });
      await page.evaluate(() => document.fonts && document.fonts.ready);
      await page.waitForSelector('#community-form');
      await page.waitForFunction(() => document.querySelectorAll('.dtrt-crisis-field, #dtrt-crisis-root').length > 0);
      await page.waitForSelector('.j-entry .new');
      const maxY = await page.evaluate(() => Math.max(0, document.documentElement.scrollHeight - innerHeight));
      const positions = new Set([0, Math.min(2277, maxY), Math.min(2346, maxY), Math.min(3518, maxY), Math.min(4691, maxY), maxY]);
      for (let y of [988, 1000, 1028, 1040, 1080, 1188, 1200, 1226, 1228, 1388, 1400, 1426, 1440]) {
        positions.add(Math.min(y, maxY));
      }
      for (let y = 0; y <= maxY; y += 80) positions.add(y);
      for (const y of [...positions].sort((a, b) => a - b)) {
        await page.evaluate((yy) => window.scrollTo(0, yy), y);
        await page.waitForTimeout(40);
        const snap = await page.evaluate(inPage);
        saw988 += snap.crisis.length;
        for (const h of snap.hits) {
          problems.push(`${pagePath} scrollY ${snap.scrollY}: dock covers ${h.tag} "${h.text}" ${h.href} at ${h.x},${h.y}`);
        }
        const covered988 = snap.crisis.filter((c) => c.covered);
        for (const h of covered988) {
          problems.push(`${pagePath} scrollY ${snap.scrollY}: dock covers 988 "${h.text}" ${h.href}`);
        }
      }
      // Form in view: dock must be away.
      await page.evaluate(() => document.getElementById('community').scrollIntoView({ block: 'center' }));
      await page.waitForTimeout(80);
      const mid = await page.evaluate(inPage);
      if (!mid.dockAway && !mid.dockHidden) {
        problems.push(`${pagePath}: dock still active while #community is in view`);
      }
      // Field focus: dock must stay away.
      await page.focus('#c-name');
      await page.waitForTimeout(80);
      const focused = await page.evaluate(inPage);
      if (!focused.dockAway && !focused.dockHidden) {
        problems.push(`${pagePath}: dock still active while a form field is focused`);
      }
      await page.evaluate(() => document.activeElement && document.activeElement.blur());
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(80);
      const top = await page.evaluate(inPage);
      if (top.dockAway) problems.push(`${pagePath}: dock stayed hidden at the top of the page`);
      await ctx.close();
    }
    assert.ok(saw988 > 0, 'expected to see at least one 988 link while scrolling');
    assert.deepEqual(problems, [], problems.join('\n'));
  } finally {
    const guard = (p) => Promise.race([p, new Promise((ok) => setTimeout(ok, 5000).unref())]);
    if (browser) await guard(browser.close());
    try { server && server.closeAllConnections?.(); } catch {}
    try { server && server.close(); } catch {}
    fs.rmSync(staged, { recursive: true, force: true });
  }
});


const PATHS = [
  { pagePath: '/', fromY: 2277, toY: 2320, href: '/gallery/#stop-04', label: 'See it · A creator hub' },
  { pagePath: '/es/', fromY: 1040, toY: 1120, href: '/es/gallery/#stop-10', label: 'Verlo · Una cara nueva' }
];

test('library homepage: incremental scroll then idle does not leave the dock over journal links (EN 2277-2320, ES 1040-1120)', async (t) => {
  if (!needBrowser(t)) return;
  const staged = fs.mkdtempSync(path.join(os.tmpdir(), 'dtrt-dock-inc-'));
  let browser, server;
  try {
    stage(staged);
    browser = await playwright.chromium.launch();
    const started = await start(staged);
    server = started.server;
    const local = started.origin;
    const problems = [];
    for (const spec of PATHS) {
      const ctx = await browser.newContext({
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 1,
        reducedMotion: 'no-preference'
      });
      const page = await ctx.newPage();
      await page.goto(local + spec.pagePath, { waitUntil: 'networkidle' });
      await page.evaluate(() => document.fonts && document.fonts.ready);
      await page.waitForSelector('#community-form');
      await page.waitForFunction(() => document.querySelectorAll('.dtrt-crisis-field, #dtrt-crisis-root').length > 0);
      // Reach the start Y from the top so the dock first hides, then wait out the 0.28s slide.
      await page.evaluate((y) => window.scrollTo(0, y), spec.fromY);
      await page.waitForTimeout(400);
      // Incremental steps with a settle longer than the transform, then 1s idle at the end.
      for (let y = spec.fromY; y <= spec.toY; y += 8) {
        await page.evaluate((yy) => window.scrollTo(0, yy), y);
        await page.waitForTimeout(400);
      }
      if ((spec.toY - spec.fromY) % 8 !== 0) {
        await page.evaluate((yy) => window.scrollTo(0, yy), spec.toY);
        await page.waitForTimeout(400);
      }
      await page.waitForTimeout(1000);
      const snap = await page.evaluate(inPage);
      const hit = snap.hits.find((h) => (h.href || '').includes(spec.href.replace(/^\/es/, '')) || (h.text || '').toLowerCase().includes(spec.label.split(' · ')[1].toLowerCase()) || (h.href || '').includes('#stop-'));
      const covered = snap.hits.filter((h) => /see it|verlo|ver la p/i.test(h.text || '') || (h.href || '').includes('#stop-') || (h.href || '').includes(spec.href));
      if (snap.hits.length) {
        problems.push(`${spec.pagePath} after incremental ${spec.fromY}->${spec.toY} (idle 1s, scrollY ${snap.scrollY}, dockAway=${snap.dockAway}): ` +
          snap.hits.map((h) => `${h.text} ${h.href}`).join('; '));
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

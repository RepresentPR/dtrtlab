// Headless gate: /live/showcase opening clears and Clip Court leaves
// "Loading…" on EN, /es/, and ?lang=es, at 390 and 1440. Serves the official
// staged tree with _headers applied so a malformed header CSP cannot hide.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { stage } = require('./stage-site.cjs');
const { start } = require('./fix7/server.cjs');

let playwright = null;
try { playwright = require('playwright'); } catch { try { playwright = require('playwright-core'); } catch {} }
const REQUIRE = process.env.FIX7_REQUIRE_BROWSER === '1' || process.env.CSP_REQUIRE_BROWSER === '1';

const VIEWPORTS = [
  { name: '390', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
  { name: '1440', viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false, deviceScaleFactor: 1 }
];
const PATHS = [
  '/live/showcase.html',
  '/es/live/showcase.html',
  '/live/showcase.html?lang=es'
];

test('showcase opening clears and Clip Court leaves Loading… (EN, /es/, ?lang=es, 390 and 1440)', async (t) => {
  if (!playwright) {
    if (REQUIRE) assert.fail('Playwright is required for the showcase gate');
    t.skip('Playwright is not installed');
    return;
  }
  const staged = fs.mkdtempSync(path.join(os.tmpdir(), 'dtrt-showcase-'));
  let server, browser;
  try {
    stage(staged);
    ({ server } = await start(staged));
    const origin = `http://127.0.0.1:${server.address().port}`;
    browser = await playwright.chromium.launch({ headless: true });
    const failures = [];
    for (const vp of VIEWPORTS) {
      for (const p of PATHS) {
        const context = await browser.newContext({
          viewport: vp.viewport,
          isMobile: vp.isMobile,
          hasTouch: vp.hasTouch,
          deviceScaleFactor: vp.deviceScaleFactor,
          reducedMotion: 'reduce',
          serviceWorkers: 'block'
        });
        const page = await context.newPage();
        const consoleHits = [];
        page.on('console', (msg) => {
          const text = msg.text();
          if (/invalid source|securitypolicyviolation|Refused to execute/i.test(text)) {
            consoleHits.push(text.slice(0, 240));
          }
        });
        await page.route('**/*', (route) => {
          try {
            const host = new URL(route.request().url()).hostname;
            if (host !== '127.0.0.1' && host !== 'localhost') return route.abort();
          } catch (e) { return route.abort(); }
          return route.continue();
        });
        try {
          await page.goto(origin + p, { waitUntil: 'domcontentloaded', timeout: 20000 });
          await page.waitForFunction(() => {
            const path = location.pathname || '';
            if (/\?/.test(location.search) && /(?:^|[?&])lang=es(?:&|$)/.test(location.search)) return false;
            const opening = document.getElementById('opening');
            const opened = !opening || opening.classList.contains('done') || opening.hasAttribute('hidden');
            const line = document.getElementById('dot-line');
            const lineOk = line && !/loading saved clip/i.test(line.textContent || '');
            const views = document.getElementById('metric-views');
            const viewsOk = views && views.textContent.trim() !== '—' && views.textContent.trim() !== '';
            return opened && lineOk && viewsOk;
          }, { timeout: 12000 });
          const info = await page.evaluate(() => ({
            path: location.pathname,
            hash: location.hash,
            openingClass: (document.getElementById('opening') || {}).className || '',
            openingHidden: !!(document.getElementById('opening') && document.getElementById('opening').hasAttribute('hidden')),
            dotLine: (document.getElementById('dot-line') || {}).textContent || '',
            views: (document.getElementById('metric-views') || {}).textContent || '',
            lang: document.documentElement.lang
          }));
          if (consoleHits.length) {
            failures.push({ path: p, vp: vp.name, console: consoleHits, info });
          }
          if (!/done/.test(info.openingClass) && !info.openingHidden) {
            failures.push({ path: p, vp: vp.name, reason: 'opening still up', info });
          }
          if (/loading saved clip/i.test(info.dotLine)) {
            failures.push({ path: p, vp: vp.name, reason: 'Clip Court still loading', info });
          }
          if (!info.views.trim() || info.views.trim() === '—') {
            failures.push({ path: p, vp: vp.name, reason: 'views still —', info });
          }
          if (p.indexOf('/es/') !== -1 || /lang=es/.test(p)) {
            if (!info.path.startsWith('/es/')) {
              failures.push({ path: p, vp: vp.name, reason: 'left ES tree', info });
            }
          }
        } catch (err) {
          failures.push({ path: p, vp: vp.name, error: String(err && err.message || err).split('\n')[0] });
        } finally {
          await context.close();
        }
      }
    }
    assert.deepEqual(failures, [], 'showcase gate failed:\n' + JSON.stringify(failures, null, 2));
  } finally {
    if (browser) await browser.close();
    if (server) server.close();
    fs.rmSync(staged, { recursive: true, force: true });
  }
});

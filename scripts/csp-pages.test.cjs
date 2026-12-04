// Headless check: 0 CSP violations on every served HTML page at 390 and 1440.
// Also, with the mobile menu open at 390, the brand and the first item must not
// be covered (elementFromPoint). Local server only; off-site requests are aborted.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const L = require('./fix7/lib.cjs');
const { start } = require('./fix7/server.cjs');
const { stage } = require('./stage-site.cjs');

let playwright = null;
try { playwright = require('playwright'); } catch { try { playwright = require('playwright-core'); } catch {} }
const REQUIRE = process.env.FIX7_REQUIRE_BROWSER === '1' || process.env.CSP_REQUIRE_BROWSER === '1';
const VIEWPORTS = [
  { name: '390', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
  { name: '1440', viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false, deviceScaleFactor: 1 },
];
const CONCURRENCY = Number(process.env.FIX7_CONCURRENCY || 6);
const SETTLE_MS = 400;
const SITE_HOST = /^(www\.)?dtrtlab\.com$/i;
async function routeAll(context, origin, local) {
  await context.route('**/*', async (route) => {
    const req = route.request();
    const u = new URL(req.url());
    if (SITE_HOST.test(u.hostname)) {
      const r = await fetch(local + u.pathname + u.search, { redirect: 'manual' });
      const headers = Object.fromEntries(r.headers);
      if (headers.location) headers.location = new URL(headers.location, origin + u.pathname).href;
      return route.fulfill({ status: r.status, headers, body: Buffer.from(await r.arrayBuffer()) });
    }
    let topNav = false;
    try { topNav = req.isNavigationRequest() && (!req.frame().parentFrame()); } catch { topNav = req.isNavigationRequest(); }
    if (topNav) return route.fulfill({ status: 200, contentType: 'text/html', body: '<title>external stub</title>external' });
    return route.abort();
  });
}

function pool(items, n, fn) {
  const out = [];
  let i = 0;
  return Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) { const k = i++; out[k] = await fn(items[k], k); }
  })).then(() => out);
}

function describeEl(top) {
  if (!top) return 'null';
  const id = top.id ? '#' + top.id : '';
  const cls = top.className && typeof top.className === 'string' && top.className.trim()
    ? '.' + top.className.trim().split(/\s+/).slice(0, 3).join('.')
    : '';
  return id + cls + ' ' + (top.tagName || '');
}

async function visitAll() {
  if (!playwright) return null;
  const staged = fs.mkdtempSync(path.join(os.tmpdir(), 'dtrt-csp-pages-'));
  stage(staged);
  const pages = L.htmlPages(staged);
  const { server, origin: local } = await start(staged);
  const origin = 'https://dtrtlab.com';
  const browser = await playwright.chromium.launch({ headless: true });
  const violations = [];
  const menuFails = [];
  const menuChecked = [];
  try {
    await pool(pages, CONCURRENCY, async (pagePath) => {
      for (const vp of VIEWPORTS) {
        const context = await browser.newContext({
          viewport: vp.viewport,
          isMobile: vp.isMobile,
          hasTouch: vp.hasTouch,
          deviceScaleFactor: vp.deviceScaleFactor,
          reducedMotion: 'reduce',
          serviceWorkers: 'block',
        });
        await routeAll(context, origin, local);
        const page = await context.newPage();
        const consoleHits = [];
        page.on('console', (msg) => {
          const text = msg.text();
          if (/invalid source|Refused to execute inline script/i.test(text)) consoleHits.push(text.slice(0, 240));
        });
        await page.addInitScript(() => {
          window.__csp = [];
          document.addEventListener('securitypolicyviolation', (e) => {
            window.__csp.push({
              effectiveDirective: e.effectiveDirective,
              violatedDirective: e.violatedDirective,
              blockedURI: e.blockedURI,
              sample: String(e.sample || '').slice(0, 120),
            });
          });
        });
        const url = origin + '/' + pagePath.replace(/^\/+/, '').replace(/index\.html$/, '').replace(/\\/g, '/');
        try {
          await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
          await page.waitForTimeout(SETTLE_MS);
          const found = await page.evaluate(() => window.__csp || []);
          if (found.length || consoleHits.length) {
            violations.push({ page: pagePath, vp: vp.name, found, console: consoleHits });
          }
          if (vp.name === '390') {
            const menu = await page.evaluate(() => {
              const btn = document.querySelector('.menu-btn, button[aria-controls="site-links"]');
              if (!btn) return { skipped: true, reason: 'no menu button' };
              const cs = getComputedStyle(btn);
              const br = btn.getBoundingClientRect();
              const visible = cs.display !== 'none' && cs.visibility !== 'hidden' && +cs.opacity !== 0 && br.width > 1 && br.height > 1 && br.bottom > 0 && br.top < innerHeight;
              if (!visible) return { skipped: true, reason: 'menu button hidden' };
              btn.click();
              const visibleBox = (el) => {
                const r = el.getBoundingClientRect();
                const top = Math.max(r.top, 0);
                const left = Math.max(r.left, 0);
                const bottom = Math.min(r.bottom, innerHeight);
                const right = Math.min(r.right, innerWidth);
                return { top, left, bottom, right, width: right - left, height: bottom - top };
              };
              const probe = (el) => {
                if (!el) return { missing: true };
                const box = visibleBox(el);
                if (box.width < 8 || box.height < 8) return { text: (el.innerText || '').trim().slice(0, 40), skipped: true, reason: 'not in viewport', box };
                const x = box.left + box.width / 2;
                const y = box.top + box.height / 2;
                const stack = document.elementsFromPoint(x, y) || [];
                const top = stack[0];
                const inEl = stack.some((n) => n === el || el.contains(n));
                const inMenu = stack.some((n) => n.closest && n.closest('#site-links, header.nav, #site-nav'));
                return {
                  text: (el.innerText || el.getAttribute('aria-label') || '').trim().slice(0, 40),
                  x, y, box,
                  hit: top ? ((top.id ? '#' + top.id : '') + (top.className && typeof top.className === 'string' && top.className.trim() ? '.' + top.className.trim().split(/\s+/).slice(0, 3).join('.') : '') + ' ' + (top.tagName || '')) : 'null',
                  covered: !(inEl || inMenu),
                };
              };
              const brand = document.querySelector('#site-nav a.brand, header.nav a.brand');
              const links = [...document.querySelectorAll('#site-links a')];
              const first = links.find((a) => {
                const b = visibleBox(a);
                return b.width >= 8 && b.height >= 8;
              }) || null;
              const brandHit = probe(brand);
              const firstHit = probe(first);
              if (first && !firstHit.skipped) {
                const box = visibleBox(first);
                const btnR = btn.getBoundingClientRect();
                const overlapW = Math.min(box.right, btnR.right) - Math.max(box.left, btnR.left);
                const overlapH = Math.min(box.bottom, btnR.bottom) - Math.max(box.top, btnR.top);
                firstHit.closeOverlaps = overlapW > 1 && overlapH > 1;
              }
              const langEl = document.querySelector('#site-links a[hreflang="es"]') || document.querySelector('#site-links a[hreflang="en"]');
              const langHit = probe(langEl);
              if (langEl && !langHit.skipped) {
                const crisis = document.getElementById('dtrt-crisis-root');
                const langBox = visibleBox(langEl);
                const cBox = crisis ? crisis.getBoundingClientRect() : null;
                const overlapW = cBox ? (Math.min(langBox.right, cBox.right) - Math.max(langBox.left, cBox.left)) : 0;
                const overlapH = cBox ? (Math.min(langBox.bottom, cBox.bottom) - Math.max(langBox.top, cBox.top)) : 0;
                langHit.crisisOverlaps = overlapW > 1 && overlapH > 1;
                const mid = document.elementsFromPoint(langHit.x, langHit.y) || [];
                const top = mid[0];
                const topIsCrisis = !!(top && (top.id === 'dtrt-crisis-root' || (top.closest && top.closest('#dtrt-crisis-root'))));
                const inLang = mid.some((n) => n === langEl || langEl.contains(n) || (n.closest && n.closest('#site-links, header.nav, #site-nav')));
                langHit.crisisOnTop = topIsCrisis && !inLang;
                if (langHit.crisisOnTop) langHit.covered = true;
              }
              return { skipped: false, brand: brandHit, first: firstHit, lang: langHit, aria: btn.getAttribute('aria-expanded') };
            });
            if (menu && !menu.skipped) {
              menuChecked.push(pagePath);
              if (menu.brand && !menu.brand.skipped && !menu.brand.missing && menu.brand.covered) {
                menuFails.push({ page: pagePath, kind: 'brand-covered', menu });
              }
              if (menu.first && !menu.first.skipped && !menu.first.missing && (menu.first.covered || menu.first.closeOverlaps)) {
                menuFails.push({ page: pagePath, kind: 'first-item-covered', menu });
              }
              if (menu.lang && !menu.lang.skipped && !menu.lang.missing && (menu.lang.covered || menu.lang.crisisOnTop)) {
                menuFails.push({ page: pagePath, kind: 'lang-toggle-covered', menu });
              }
            }
          }
        } catch (err) {
          violations.push({ page: pagePath, vp: vp.name, error: String(err && err.message || err) });
        } finally {
          await context.close();
        }
      }
    });
  } finally {
    await browser.close();
    server.close();
    fs.rmSync(staged, { recursive: true, force: true });
  }
  return { violations, menuFails, menuChecked };
}

let cached = null;
async function results(t) {
  if (!playwright) {
    if (REQUIRE) assert.fail('Playwright is required for the CSP page check');
    t.skip('Playwright is not installed');
    return null;
  }
  if (!cached) cached = await visitAll();
  return cached;
}

test('0 CSP violations or invalid-source console errors on every page at 390 and 1440', async (t) => {
  const r = await results(t);
  if (!r) return;
  assert.equal(r.violations.length, 0, 'CSP violations, invalid source, or load errors:\n' + JSON.stringify(r.violations, null, 2));
});

test('open mobile menu does not cover the brand or the first item at 390', async (t) => {
  const r = await results(t);
  if (!r) return;
  assert.ok(r.menuChecked.length > 0, 'expected to open a mobile menu on at least one page');
  assert.equal(r.menuFails.length, 0, 'open menu covered the brand, first item, or EN/ES toggle at 390:\n' + JSON.stringify(r.menuFails, null, 2));
});

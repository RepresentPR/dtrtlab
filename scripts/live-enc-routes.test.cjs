// Gate: retired /live/owner.enc.json (and any /live/*.enc.json) 404 no-store
// on the Worker, and _routes.json includes the exact paths so the request
// never falls through to Pages asset preservation. Do not include /live/*.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ROOT } = require('./stage-site.cjs');

function isLiveEncJson(p) {
  return /^\/(es\/)?live\/[^/]+\.enc\.json$/i.test(p);
}

test('isLiveEncJson matches only live ciphertext paths', () => {
  for (const p of ['/live/owner.enc.json', '/es/live/owner.enc.json', '/live/foo.enc.json', '/LIVE/OWNER.ENC.JSON']) {
    assert.equal(isLiveEncJson(p), true, p);
  }
  for (const p of ['/live/', '/live/index.html', '/live/dashboard.js', '/live/owner.json', '/live/owner.enc.json/x', '/elsewhere/owner.enc.json', '/es/lab/owner.enc.json']) {
    assert.equal(isLiveEncJson(p), false, p);
  }
});

test('repo worker 404s live ciphertext with no-store before serveStatic', () => {
  const src = fs.readFileSync(path.join(ROOT, 'cloudflare/_worker.js'), 'utf8');
  assert.match(src, /function isLiveEncJson\(/);
  assert.match(src, /isLiveEncJson\(lower\) \|\| isLiveEncJson\(raw\)/);
  assert.match(src, /return plain\(404, 'Not found'\)/);
  assert.doesNotMatch(src, /Do not 404 it/);
  const helper = src.match(/function isLiveEncJson\(p\) \{[\s\S]*?\n\}/);
  assert.ok(helper, 'isLiveEncJson helper missing');
  // Same regex the worker ships: keep this test in lockstep with the helper.
  const m = helper[0].match(/return (\/.+\/i)\.test\(p\)/);
  assert.ok(m, 'helper regex missing');
  const re = eval(m[1]);
  assert.equal(re.test('/live/owner.enc.json'), true);
  assert.equal(re.test('/es/live/owner.enc.json'), true);
  assert.equal(re.test('/live/index.html'), false);
  const idx = src.indexOf('if (isLiveEncJson(lower)');
  const staticIdx = src.indexOf('return serveStatic(request, env, url)');
  assert.ok(idx > 0 && staticIdx > idx, 'enc 404 must run before serveStatic');
  assert.match(src, /function plain\([\s\S]*'Cache-Control': 'no-store'/);
});

test('repo _routes.json includes exact owner.enc.json paths and not /live/*', () => {
  const routes = JSON.parse(fs.readFileSync(path.join(ROOT, '_routes.json'), 'utf8'));
  assert.ok(routes.include.includes('/live/owner.enc.json'));
  assert.ok(routes.include.includes('/es/live/owner.enc.json'));
  assert.equal(routes.include.includes('/live/*'), false);
  assert.equal(routes.include.includes('/es/live/*'), false);
  assert.equal(routes.include.includes('/*'), false);
});

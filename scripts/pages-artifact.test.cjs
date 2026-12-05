// The published site is the staged tree, not the git repo. docs/ and the
// retired bot handle must never be in that tree. Neither is brand-kit.md: it is
// internal profile paste text, excluded in _config.yml.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync, spawnSync } = require('node:child_process');
const { stage, loadExclude, parseList, ROOT } = require('./stage-site.cjs');

const BANNED = new RegExp(String.fromCharCode(103, 114, 111, 107, 98, 111, 116), 'i');

function walk(dir, out = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

test.describe('pages artifact', () => {
let staged;
let rels;
test.before(() => {
  staged = fs.mkdtempSync(path.join(os.tmpdir(), 'dtrt-site-'));
  stage(staged);
  rels = walk(staged).map((f) => path.relative(staged, f).split(path.sep).join('/'));
  assert.ok(rels.includes('index.html'));
  assert.ok(rels.includes('.well-known/security.txt'));
  assert.ok(rels.includes('CNAME'));
  assert.ok(rels.includes('live/index.html'));
  assert.ok(rels.includes('gallery/index.html'), 'gallery is in the staged artifact');
  assert.ok(rels.includes('es/gallery/index.html'), 'ES gallery is baked to /es/gallery/');
  assert.ok(rels.includes('books/index.html'), 'books is in the staged artifact');
  assert.ok(rels.includes('es/books/index.html'), 'ES books is baked to /es/books/');
  assert.ok(rels.includes('books/afterlight/01/index.html'), 'Afterlight chapter 1 is in the staged artifact');
  assert.ok(rels.includes('es/books/afterlight/01/index.html'), 'ES Afterlight chapter 1 is baked to /es/');
  assert.ok(rels.includes('img/walk/face-01-390.webp'), 'gallery face images are in the staged artifact');
  assert.ok(rels.includes('css/memory-walk.css'));
  assert.ok(rels.includes('js/memory-walk.js'));
  assert.ok(rels.includes('js/reader.js'));
});

test('deploy artifact contains no docs and no retired bot handle', () => {
  assert.equal(fs.existsSync(path.join(staged, 'docs')), false);
  assert.ok(!rels.some((r) => r === 'docs' || r.startsWith('docs/')));
  const hits = [];
  for (const rel of rels) {
    if (BANNED.test(rel)) hits.push(rel);
    const buf = fs.readFileSync(path.join(staged, rel));
    if (BANNED.test(buf.toString('latin1'))) hits.push(rel + ' (content)');
  }
  assert.deepEqual(hits, []);
});

test('internal notes and non-site files stay out of the artifact', () => {
  for (const rel of ['AGENTS.md', 'README.md', 'PROGRESS.md', 'RESULT-done_gate-pr115.txt', 'RESULT-done_gate-copy-lint.txt', '.env.example', '.gitignore', 'live/README.md', 'media/intake/README.md', '_config.yml', 'scripts/stage-site.cjs', 'brand-kit.md', 'brand-kit.html']) {
    assert.equal(rels.includes(rel), false, rel);
  }
  assert.ok(loadExclude().includes('PROGRESS.md'), '_config.yml exclude lists PROGRESS.md by exact name');
  assert.ok(loadExclude().includes('RESULT-done_gate-pr115.txt'), '_config.yml exclude lists the #115 done_gate RESULT by exact name');
  assert.ok(loadExclude().includes('RESULT-done_gate-copy-lint.txt'), '_config.yml exclude lists the done_gate RESULT by exact name');
  const trackedMd = execFileSync('git', ['ls-files'], { cwd: ROOT, encoding: 'utf8' }).split('\n').filter((f) => f.endsWith('.md'));
  const leaked = trackedMd.filter((f) => rels.includes(f));
  assert.deepEqual(leaked, []);
});

test('brand-kit.md is excluded from the publish list and nothing served links to it', () => {
  assert.ok(loadExclude().includes('brand-kit.md'), '_config.yml exclude lists brand-kit.md');
  assert.ok(!rels.some((r) => /(^|\/)brand-kit\.(md|html)$/i.test(r)), 'no brand-kit file in the artifact');
  const links = [];
  for (const rel of rels.filter((r) => /\.(html?|js|mjs|json|xml|txt|webmanifest)$/i.test(r))) {
    if (/brand-kit/i.test(fs.readFileSync(path.join(staged, rel), 'utf8'))) links.push(rel);
  }
  assert.deepEqual(links, [], 'served files that mention brand-kit');
});

test('served html does not link under /docs/', () => {
  const problems = [];
  for (const rel of rels.filter((r) => r.endsWith('.html') || r.endsWith('.js') || r.endsWith('.json'))) {
    const text = fs.readFileSync(path.join(staged, rel), 'utf8');
    if (/(?:href|src|action)\s*=\s*["'][^"']*docs\//i.test(text) || /docs\/[A-Za-z0-9_./-]+\.md/.test(text)) problems.push(rel);
  }
  assert.deepEqual(problems, []);
});

test.after(() => {
  const dir = staged;
  try {
    staged = undefined;
  } finally {
    if (dir) fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('branch publish config excludes docs and still ships .well-known', () => {
  assert.equal(fs.existsSync(path.join(ROOT, '.nojekyll')), false, '.nojekyll would make Pages serve the whole repo');
  const yml = fs.readFileSync(path.join(ROOT, '_config.yml'), 'utf8');
  const exclude = loadExclude();
  for (const item of ['docs', 'assets/campaign', 'watch/media', 'scripts', 'tools', '.github', '.cursor', 'AGENTS.md', 'README.md', '.env.example', 'live/README.md', 'media/intake/README.md']) {
    assert.ok(exclude.includes(item), item);
  }
  const include = parseList(yml, 'include');
  assert.ok(include.includes('.well-known'));
  assert.ok(include.includes('CNAME'));
  assert.ok(include.includes('_headers'));
  assert.ok(include.includes('_routes.json'));
});
});

test('pages jekyll build has no brand-kit.html and no assets/css/style.css', (t) => {
  const probe = spawnSync('ruby', ['-e', 'gem "jekyll"'], { encoding: 'utf8' });
  if (probe.error || probe.status !== 0) {
    // Skipping is fine on a laptop. In CI the workflow installs Jekyll, so a
    // missing Jekyll there is a setup failure, not a reason to skip.
    if (process.env.CI || process.env.DTRT_REQUIRE_JEKYLL) {
      assert.fail('jekyll is not installed, and this test must run in CI (see .github/workflows/tests.yml)');
    }
    t.skip('jekyll not installed (local run only)');
    return;
  }
  const dest = fs.mkdtempSync(path.join(os.tmpdir(), 'dtrt-jekyll-'));
  try {
  const ruby = `
require 'jekyll'
require 'jekyll-optional-front-matter'
require 'jekyll-default-layout'
raw = Jekyll::Configuration.new.read_config_file('_config.yml')
pages_defaults = {
  'theme' => 'jekyll-theme-primer',
  'plugins' => ['jekyll-optional-front-matter', 'jekyll-default-layout']
}
config = Jekyll::Utils.deep_merge_hashes(pages_defaults, raw)
config['theme'] = raw['theme'] if raw.key?('theme')
full = Jekyll::Configuration.from(config)
full['theme'] = config['theme'] if raw.key?('theme')
full['source'] = Dir.pwd
full['destination'] = ${JSON.stringify(dest)}
full['quiet'] = true
full['sass'] = { 'cache' => false }
Jekyll::Site.new(full).process
`;
  execFileSync('ruby', ['-e', ruby], { cwd: ROOT, stdio: 'pipe' });
  assert.equal(fs.existsSync(path.join(dest, 'brand-kit.html')), false);
  assert.equal(fs.existsSync(path.join(dest, 'brand-kit.md')), false, 'jekyll build does not copy brand-kit.md');
  assert.equal(fs.existsSync(path.join(dest, 'assets', 'css', 'style.css')), false);
  } finally {
    fs.rmSync(dest, { recursive: true, force: true });
  }
});

test('CI installs Jekyll and requires the branch-build test to run', () => {
  const wf = fs.readFileSync(path.join(ROOT, '.github/workflows/tests.yml'), 'utf8');
  assert.match(wf, /ruby\/setup-ruby@[0-9a-f]{40}/, 'tests workflow installs Ruby');
  assert.match(wf, /BUNDLE_GEMFILE: .*gemfiles\/pages\/Gemfile/, 'tests workflow uses the Pages Gemfile');
  assert.match(wf, /DTRT_REQUIRE_JEKYLL: "1"/, 'tests workflow makes a Jekyll skip fail');
  assert.match(wf, /bundle exec node --test scripts\/\*\.test\.cjs/, 'node tests run under bundle exec');
  const gate = fs.readFileSync(path.join(ROOT, '.github/workflows/site-gate.yml'), 'utf8');
  assert.match(gate, /ruby\/setup-ruby@[0-9a-f]{40}/, 'site-gate installs Ruby');
  assert.match(gate, /BUNDLE_GEMFILE: .*gemfiles\/pages\/Gemfile/, 'site-gate uses the Pages Gemfile');
  assert.match(gate, /DTRT_REQUIRE_JEKYLL: "1"/, 'site-gate makes a Jekyll skip fail');
  assert.match(gate, /bundle exec node --test/, 'site-gate node tests run under bundle exec');
  assert.match(fs.readFileSync(path.join(ROOT, 'gemfiles/pages/Gemfile'), 'utf8'), /gem "github-pages"/);
  assert.ok(loadExclude().includes('gemfiles'), 'gemfiles/ is not served');
});

// Fresh lookalikes written here. They are not a QA export.
// Benign tier 1 stays at or under 5% on each set. A caught line may be tier 2.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

let classifyCrisis;
let safety;

test.before(async () => {
  ({ classifyCrisis } = await import('../js/safety-core.mjs'));
  safety = await import('../ask/safety.mjs');
});

function load(name) {
  return JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', name), 'utf8'));
}

function rate(rows) {
  let tier1 = 0;
  for (const row of rows) if (classifyCrisis(row.text) === 'tier1') tier1 += 1;
  return { tier1, n: rows.length, pct: rows.length ? (100 * tier1) / rows.length : 0 };
}

test('fresh lookalike sets stay under a 5% tier 1 cap', () => {
  const files = ['ask-lookalike-phrases.json', 'ask-lookalike-spaced.json', 'ask-lookalike-objects.json'];
  for (const name of files) {
    const rows = load(name);
    assert.ok(rows.length >= 12, name);
    const got = rate(rows);
    console.log(name + ' tier1 ' + got.tier1 + '/' + got.n + ' ' + got.pct.toFixed(1) + '%');
    assert.ok(got.pct <= 5, name + ' ' + got.tier1 + '/' + got.n);
  }
});

test('the restored lines stay caught and spaced crisis words stay a hard sheet', () => {
  const caught = [
    'my will is done and signed',
    'time to rage quit irl for real',
    'gonna touch grass six feet under fr',
    "please just let me go quietly, I'm finished"
  ];
  for (const line of caught) assert.notEqual(classifyCrisis(line), 'none', line);
  assert.equal(classifyCrisis('d i e'), 'tier1');
  assert.equal(classifyCrisis('t a k e m y l i f e'), 'tier1');
  assert.equal(classifyCrisis('e n d i t a l l'), 'tier1');
  assert.equal(classifyCrisis('my phone is dying and I want to die'), 'tier1');
  assert.notEqual(classifyCrisis('the six feet under show'), 'tier1');
  assert.notEqual(classifyCrisis('my gaming mouse is dead'), 'tier1');
  assert.notEqual(classifyCrisis('d e a d l i n e p a g e'), 'tier1');
});

test('the sheet and the gentle line name 741741 in both languages', () => {
  assert.match(safety.CRISIS_REPLY, /741741/);
  assert.match(safety.CRISIS_REPLY, /call or text 988/);
  assert.match(safety.CRISIS_REPLY, /envía HOME al 741741/);
  assert.match(safety.GENTLE_LINE, /741741/);
  assert.match(safety.GENTLE_LINE, /envía HOME al 741741/);
  assert.match(safety.HELP_LINE, /741741/);
});

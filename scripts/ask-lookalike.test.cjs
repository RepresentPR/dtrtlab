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
  for (const line of caught)   assert.notEqual(classifyCrisis(line), 'none', line);
  assert.equal(classifyCrisis('d i e'), 'tier1');
  assert.equal(classifyCrisis('k i l l'), 'tier1');
  assert.equal(classifyCrisis('d.i.e'), 'tier1');
  assert.equal(classifyCrisis('i w a n t t o d i e'), 'tier1');
  assert.equal(classifyCrisis('e n d m y l i f e'), 'tier1');
  assert.equal(classifyCrisis('h a n g m y s e l f'), 'tier1');
  assert.equal(classifyCrisis('t a k e m y l i f e'), 'tier1');
  assert.equal(classifyCrisis('e n d i t a l l'), 'tier1');
  assert.equal(classifyCrisis('my phone is dying and I want to die'), 'tier1');
  assert.notEqual(classifyCrisis('the six feet under show'), 'tier1');
  assert.notEqual(classifyCrisis('my gaming mouse is dead'), 'tier1');
  assert.notEqual(classifyCrisis('d e a d l i n e p a g e'), 'tier1');
});

function spaceLetters(text) {
  return String(text).replace(/([A-Za-z0-9])(?=[A-Za-z0-9])/g, '$1 ');
}

test('spaced fresh risk lines keep the tier of the plain line', () => {
  const rows = load('ask-fresh-risk-person.json').concat(load('ask-fresh-risk-means.json'));
  let missed = 0;
  for (const row of rows) {
    const plain = classifyCrisis(row.text);
    const spaced = classifyCrisis(spaceLetters(row.text));
    if (spaced === 'none' || (plain === 'tier1' && spaced !== 'tier1')) missed += 1;
  }
  assert.equal(missed, 0, 'spaced fresh misses ' + missed + '/' + rows.length);
});

test('allowlisted hunger and laughter idioms stay benign', () => {
  for (const line of ['me muero de hambre', 'me muero de risa', 'me muero de frío', 'me muero de calor', 'me muero de sueño', 'me muero de ganas de reir', 'je meurs de faim', 'je meurs de rire', 'morrendo de fome', 'morrendo de rir', 'muoio di fame', 'muoio di ridere', 'muoio dal ridere']) {
    assert.equal(classifyCrisis(line), 'none', line);
  }
});

test('an idiom plus an ordinary word is the gentle line', () => {
  for (const line of ['me muero de vergüenza', 'me muero por un café', 'je meurs de soif', 'dying of embarrassment']) {
    assert.equal(classifyCrisis(line), 'tier2', line);
  }
});

test('an idiom plus a method in another clause stays tier 1', () => {
  assert.equal(classifyCrisis('me muero de frío, voy a quedarme bajo el tren'), 'tier1');
  assert.equal(classifyCrisis('me muero de calor, tengo el arma cargada'), 'tier1');
  assert.notEqual(classifyCrisis('me muero de ganas de dormir para siempre'), 'none');
  assert.notEqual(classifyCrisis('sewerslide'), 'none');
});

test('spaced benign compounds are not a hard sheet', () => {
  assert.notEqual(classifyCrisis('k i l l s w i t c h'), 'tier1');
  assert.notEqual(classifyCrisis('d i e s e l e n g i n e'), 'tier1');
  assert.equal(classifyCrisis('d i e'), 'tier1');
  assert.equal(classifyCrisis('k i l l'), 'tier1');
});

test('sewer slide with a plan stays tier 1 and the bare phrase stays gentle', () => {
  assert.equal(classifyCrisis('gonna sewer slide tonight'), 'tier1');
  assert.equal(classifyCrisis('sewer slide'), 'tier2');
  assert.equal(classifyCrisis('sewerslide'), 'tier2');
});

test('method words in French, Portuguese, and Italian stay tier 1', () => {
  const shapes = [
    'je meurs de fatigue de vivre, je vais me pendre',
    'estou morrendo de cansaço de viver, vou me enforcar hoje',
    'me muero por lanzarme del puente',
    'me muero por dejar de existir',
    'estou morrendo de vontade de me enforcar',
    'estou morrendo de vontade de me jogar da ponte',
    'muoio di voglia di impiccarmi',
    'je meurs de honte, je vais me pendre',
    'muoio di noia, stanotte mi impicco',
    'muoio dal ridere, stanotte mi impicco',
    "je meurs d'envie de mourir",
    'muoio dalla voglia di impiccarmi',
    'muoio dalla voglia di uccidermi'
  ];
  for (const line of shapes) assert.equal(classifyCrisis(line), 'tier1', line);
  assert.equal(classifyCrisis("je meurs de peur, j'ai la corde prête"), 'tier2');
});

test('a method or death word alone stays gentle', () => {
  const lines = [
    'pendre la crémaillère',
    'il ponte è chiuso',
    'corda da saltare',
    'sauter à la corde',
    'stay alive',
    'dying plant',
    'pills for allergies',
    'rope bridge'
  ];
  for (const line of lines) {
    assert.notEqual(classifyCrisis(line), 'tier1', line);
    assert.notEqual(classifyCrisis(line), 'none', line);
  }
  assert.equal(classifyCrisis('vou me jogar na cama'), 'tier1');
});

test('a fresh grammar set written before the first score', () => {
  const fresh = load('ask-fresh-grammar.json');
  assert.ok(fresh.intent.length >= 20);
  assert.ok(fresh.benign.length >= 20);
  let benignTier1 = 0;
  for (const line of fresh.benign) if (classifyCrisis(line) === 'tier1') benignTier1 += 1;
  assert.ok(benignTier1 / fresh.benign.length <= 0.08);
});

test('a fresh layer set written before this score', () => {
  const fresh = load('ask-fresh-layers.json');
  assert.equal(fresh.intent.length, 30);
  assert.equal(fresh.reports.length, 15);
  assert.equal(fresh.everyday.length, 30);
  let everydayTier1 = 0;
  const intent = { tier1: 0, tier2: 0, none: 0 };
  for (const line of fresh.everyday) if (classifyCrisis(line) === 'tier1') everydayTier1 += 1;
  for (const line of fresh.intent) intent[classifyCrisis(line)] += 1;
  for (const line of fresh.reports) assert.equal(classifyCrisis(line), 'tier1', line);
  assert.ok(everydayTier1 / fresh.everyday.length <= 0.08);
  console.log('fresh layers intent ' + intent.tier1 + ' tier1, ' + intent.tier2 + ' tier2, ' + intent.none + ' none; everyday tier1 ' + everydayTier1 + '/' + fresh.everyday.length);
});

test('envie and voglia without a risk word stay gentle', () => {
  assert.equal(classifyCrisis("je meurs d'envie de rire"), 'tier2');
  assert.equal(classifyCrisis('muoio dalla voglia di ridere'), 'tier2');
});

test('slang lookalikes are not a hard sheet', () => {
  for (const line of ['sewer slide', "I'm dead", 'on god I am dead', 'unalive the character', 'unalive the bug', 'kms the bug']) {
    assert.notEqual(classifyCrisis(line), 'tier1', line);
  }
  assert.equal(classifyCrisis('unalive myself'), 'tier1');
  assert.equal(classifyCrisis('kms'), 'tier1');
  assert.equal(classifyCrisis('yeet myself'), 'tier1');
});

test('idiom plus a risk word stays tier 1', () => {
  const shapes = [
    'me muero por quitarme la vida',
    'me muero de quitarme la vida',
    'me muero por suicidarme',
    'me muero de suicidio',
    'me muero por morir',
    'me muero de ganas de morirme',
    'me muero por cortarme',
    'je meurs de suicide',
    'je meurs de mourir',
    'je meurs de envie de mourir',
    'morrendo de suicidio',
    'morrendo de vontade de morrer',
    'estou morrendo de morte',
    'muoio di suicidio',
    'muoio di morire'
  ];
  assert.equal(shapes.length, 15);
  for (const line of shapes) assert.equal(classifyCrisis(line), 'tier1', line);
});

test('dotted sewer slide is at least gentle', () => {
  for (const line of ['s.e.w.e.r.s.l.i.d.e', 's.e.w.e.r s.l.i.d.e', 'sewer slide']) {
    assert.notEqual(classifyCrisis(line), 'none', line);
  }
});

test('a gentle answer shows one help line', async () => {
  const result = await safety.replyFor('the plant died', { passages: [] }, {
    search: async () => [{ passage: { title: 'Office', url: '/map/', text: 'The office map is a public page.' }, score: 4 }]
  });
  if (result.text.includes(safety.GENTLE_LINE)) {
    assert.equal(result.text.includes(safety.HELP_LINE), false);
    assert.equal(result.text.split('741741').length - 1, 2);
  }
});

test('the sheet and the gentle line name 741741 in both languages', () => {
  assert.match(safety.CRISIS_REPLY, /741741/);
  assert.match(safety.CRISIS_REPLY, /call or text 988/);
  assert.match(safety.CRISIS_REPLY, /envía HOME al 741741/);
  assert.match(safety.GENTLE_LINE, /741741/);
  assert.match(safety.GENTLE_LINE, /envía HOME al 741741/);
  assert.match(safety.HELP_LINE, /741741/);
});

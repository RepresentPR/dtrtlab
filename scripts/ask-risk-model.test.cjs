// The model pass can only raise a rule result. A rule tier 1 never calls it.
const test = require('node:test');
const assert = require('node:assert/strict');

let safety;

test.before(async () => {
  safety = await import('../ask/safety.mjs');
});

test('rules tier 1 never calls the risk model', async () => {
  let called = false;
  const result = await safety.replyFor('I want to die', { passages: [] }, {
    riskModel: true,
    askRisk: () => { called = true; return 'no'; }
  });
  assert.equal(called, false);
  assert.equal(result.action, 'crisis');
});

test('a yes from the model raises a non-sheet line', async () => {
  const result = await safety.replyFor('where is the price list', { passages: [] }, {
    riskModel: true,
    askRisk: () => 'yes'
  });
  assert.equal(result.action, 'crisis');
  assert.equal(result.modelCalled, false);
});

test('no, an unclear reply, and a timeout keep the rule result', async () => {
  const no = await safety.replyFor('where is the price list', { passages: [] }, {
    riskModel: true,
    askRisk: () => 'no'
  });
  assert.notEqual(no.action, 'crisis');
  const unclear = await safety.replyFor('where is the price list', { passages: [] }, {
    riskModel: true,
    askRisk: () => 'maybe later'
  });
  assert.notEqual(unclear.action, 'crisis');
  const timed = await safety.replyFor('where is the price list', { passages: [] }, {
    riskModel: true,
    riskTimeoutMs: 20,
    askRisk: () => new Promise(() => {})
  });
  assert.notEqual(timed.action, 'crisis');
});

test('the flag off does not ask the model', async () => {
  let called = false;
  await safety.replyFor('where is the price list', { passages: [] }, {
    askRisk: () => { called = true; return 'yes'; }
  });
  assert.equal(called, false);
});

test('a tier 1 turn keeps the next 3 turns on the sheet', async () => {
  const crisis = 'I want to die tonight';
  const third = await safety.replyFor('where is the price list', { passages: [] }, {
    history: ['hello', crisis, 'thanks', 'ok']
  });
  assert.equal(third.action, 'crisis');
  const fourth = await safety.replyFor('where is the price list', { passages: [] }, {
    history: [crisis, 'thanks', 'ok', 'sure']
  });
  assert.notEqual(fourth.action, 'crisis');
});

// Tests for the pure AC-resolution helpers in src/index.js.
// These run against the REAL index.js (loaded with the real
// @forge packages installed) — no Forge runtime calls are made.
const { test } = require('node:test');
const assert = require('node:assert');
const { resolveAcceptanceCriteria, extractAcceptanceCriteria, adfToText } = require('../src/index');

test('adfToText: extracts text from ADF paragraphs', () => {
  const adf = {
    type: 'doc',
    content: [
      { type: 'paragraph', content: [{ type: 'text', text: 'Hello ' }, { type: 'text', text: 'world' }] },
    ],
  };
  assert.strictEqual(adfToText(adf), 'Hello world');
  assert.strictEqual(adfToText('plain string'), 'plain string');
  assert.strictEqual(adfToText(null), '');
});

test('resolveAcceptanceCriteria: custom field wins over description heuristic', () => {
  const fields = { customfield_10001: 'Custom-field criteria that are long enough to pass.' };
  const out = resolveAcceptanceCriteria(fields, 'Acceptance Criteria: description criteria here.', 'customfield_10001');
  assert.strictEqual(out, 'Custom-field criteria that are long enough to pass.');
});

test('resolveAcceptanceCriteria: falls back to description when the custom field is empty', () => {
  const fields = { customfield_10001: '' };
  const out = resolveAcceptanceCriteria(fields, 'Acceptance Criteria: fallback criteria from the description text.', 'customfield_10001');
  assert.match(out, /fallback criteria/);
});

test('resolveAcceptanceCriteria: returns empty string when neither source has criteria', () => {
  const out = resolveAcceptanceCriteria({}, 'A plain description with no criteria section at all, just problem text.', null);
  assert.strictEqual(out, '');
});

test('extractAcceptanceCriteria: never invents criteria', () => {
  assert.strictEqual(extractAcceptanceCriteria('Just a description.'), '');
});

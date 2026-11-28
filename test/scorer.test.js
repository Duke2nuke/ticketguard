// Tests for the TicketGuard scorer — node:test + node:assert.
// These test the REAL scorer in src/scorer.js, not a copy.
// Weights: AC 30, description 20, duplicate 15, assignee 10,
// stale 10, spec 15. Total 100. RED < 60, AMBER 60-79, GREEN >= 80.
const { test } = require('node:test');
const assert = require('node:assert');
const { scoreTicket, findDuplicates } = require('../src/scorer');

function baseTicket(overrides) {
  return {
    key: 'TG-1',
    summary: 'Fix login redirect loop on SSO callback',
    description:
      'When a user signs in with SSO the app redirects back to the login page instead of the dashboard. Reproduced on staging with a fresh session and cleared cookies. Expected: after SSO the user lands on the dashboard.',
    acceptanceCriteria:
      'After SSO login the user lands on the dashboard, and a second login attempt does not loop back to the login page.',
    status: 'To Do',
    assignee: 'aarambh',
    updatedDaysAgo: 2,
    linkedConfluence: null,
    comments: [],
    ...(overrides || {}),
  };
}
const emptyCtx = { similarIssues: [], confluenceConflict: false };

test('acceptance criteria: present and long enough passes', () => {
  const r = scoreTicket(baseTicket(), emptyCtx);
  assert.strictEqual(r.checks.find((c) => c.id === 'has-acceptance-criteria').passed, true);
  assert.strictEqual(r.score, 100);
});

test('acceptance criteria: missing fails (30 pts)', () => {
  const r = scoreTicket(baseTicket({ acceptanceCriteria: '' }), emptyCtx);
  assert.strictEqual(r.checks.find((c) => c.id === 'has-acceptance-criteria').passed, false);
  assert.strictEqual(r.score, 70);
  assert.strictEqual(r.verdict, 'AMBER');
});

test('acceptance criteria: under 20 chars fails', () => {
  const r = scoreTicket(baseTicket({ acceptanceCriteria: 'It works.' }), emptyCtx);
  assert.strictEqual(r.checks.find((c) => c.id === 'has-acceptance-criteria').passed, false);
});

test('description: complete passes; short fails', () => {
  assert.strictEqual(scoreTicket(baseTicket(), emptyCtx).checks.find((c) => c.id === 'description-complete').passed, true);
  const r = scoreTicket(baseTicket({ description: 'Fix it.' }), emptyCtx);
  assert.strictEqual(r.checks.find((c) => c.id === 'description-complete').passed, false);
  assert.strictEqual(r.score, 80);
});

test('description: template headings only fails', () => {
  const r = scoreTicket(
    baseTicket({ description: '# Description\n\n## Acceptance Criteria\n\n## Notes\n' }),
    emptyCtx
  );
  assert.strictEqual(r.checks.find((c) => c.id === 'description-complete').passed, false);
});

test('duplicate: identical ticket fails at similarity 1.0', () => {
  const ticket = baseTicket();
  const dups = findDuplicates(ticket, [{ key: 'TG-99', summary: ticket.summary, description: ticket.description }]);
  assert.strictEqual(dups[0].similarity, 1);
  const r = scoreTicket(ticket, { similarIssues: [{ key: 'TG-99', summary: ticket.summary, description: ticket.description }], confluenceConflict: false });
  assert.strictEqual(r.checks.find((c) => c.id === 'no-duplicate').passed, false);
});

test('duplicate: unrelated ticket passes (Jaccard below 0.8)', () => {
  const ticket = baseTicket();
  const other = { key: 'TG-88', summary: 'Add dark mode to the mobile app', description: 'Users want a dark theme for night use on phones.' };
  const dups = findDuplicates(ticket, [other]);
  assert.ok(dups[0].similarity < 0.8, `expected < 0.8, got ${dups[0].similarity}`);
  const r = scoreTicket(ticket, { similarIssues: [other], confluenceConflict: false });
  assert.strictEqual(r.checks.find((c) => c.id === 'no-duplicate').passed, true);
});

test('assignee: missing assignee fails (10 pts)', () => {
  const r = scoreTicket(baseTicket({ assignee: '' }), emptyCtx);
  assert.strictEqual(r.checks.find((c) => c.id === 'assignee-ready').passed, false);
  assert.strictEqual(r.score, 90);
  assert.strictEqual(r.verdict, 'GREEN');
});

test('stale: 30 days passes, 31 days fails', () => {
  assert.strictEqual(scoreTicket(baseTicket({ updatedDaysAgo: 30 }), emptyCtx).checks.find((c) => c.id === 'not-stale').passed, true);
  assert.strictEqual(scoreTicket(baseTicket({ updatedDaysAgo: 31 }), emptyCtx).checks.find((c) => c.id === 'not-stale').passed, false);
});

test('spec: reported conflict fails; no linked spec passes without inventing one', () => {
  const conflict = scoreTicket(baseTicket({ linkedConfluence: 'https://example.atlassian.net/wiki/spaces/ENG/pages/1' }), { similarIssues: [], confluenceConflict: true });
  assert.strictEqual(conflict.checks.find((c) => c.id === 'spec-agrees').passed, false);
  const noSpec = scoreTicket(baseTicket({ linkedConfluence: null }), emptyCtx);
  const check = noSpec.checks.find((c) => c.id === 'spec-agrees');
  assert.strictEqual(check.passed, true);
  assert.match(check.evidence, /no linked spec/);
});

test('score boundary: 60 is AMBER not RED (fail AC 30 + assignee 10)', () => {
  const r = scoreTicket(baseTicket({ acceptanceCriteria: '', assignee: '' }), emptyCtx);
  assert.strictEqual(r.score, 60);
  assert.strictEqual(r.verdict, 'AMBER');
});

test('score boundary: 55 is RED (fail description 20 + duplicate 15 + stale 10)', () => {
  // The duplicate candidate must match the ticket's own (short)
  // text — a candidate built from the long base description would
  // not be a duplicate of this short ticket at all.
  const short = baseTicket({ description: 'Too short.', updatedDaysAgo: 45 });
  const r2 = scoreTicket(short, {
    similarIssues: [{ key: 'TG-99', summary: short.summary, description: short.description }],
    confluenceConflict: false,
  });
  assert.strictEqual(r2.score, 55);
  assert.strictEqual(r2.verdict, 'RED');
});

test('score boundary: 79 is AMBER (fail 25 is not reachable in 5-pt steps — 75 is AMBER) and 80 is GREEN', () => {
  // Weights are multiples of 5, so 79 can never occur; the boundary
  // that matters is 75 (AMBER) vs 80 (GREEN).
  const amber = scoreTicket(baseTicket({ updatedDaysAgo: 45 }), {
    similarIssues: [{ key: 'TG-99', summary: baseTicket().summary, description: baseTicket().description }],
    confluenceConflict: false,
  });
  assert.strictEqual(amber.score, 75);
  assert.strictEqual(amber.verdict, 'AMBER');
  const green = scoreTicket(baseTicket({ description: 'Too short.' }), emptyCtx);
  assert.strictEqual(green.score, 80);
  assert.strictEqual(green.verdict, 'GREEN');
});

test('fixDraft never invents spec content', () => {
  const r = scoreTicket(
    baseTicket({ acceptanceCriteria: '', linkedConfluence: 'https://example.atlassian.net/wiki/spaces/ENG/pages/9' }),
    { similarIssues: [], confluenceConflict: true }
  );
  const draft = r.fixDraft.join(' ');
  assert.doesNotMatch(draft, /PCI-DSS|vault_token|token v3|zero-drift/i);
  assert.match(draft, /acceptance criteria/i);
});

test('blockers list names only the failed checks', () => {
  const r = scoreTicket(baseTicket({ acceptanceCriteria: '', assignee: '' }), emptyCtx);
  assert.deepStrictEqual(r.blockers, ['Acceptance criteria present', 'Assignee set']);
});

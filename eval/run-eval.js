// Golden-set eval for the TicketGuard scorer.
// Runs the REAL scorer (src/scorer.js) on all 10 eval tickets.
// Exits non-zero if any case fails. Usage: node eval/run-eval.js
const fs = require('node:fs');
const path = require('node:path');
const { scoreTicket } = require('../src/scorer');

const setPath = path.join(__dirname, 'eval-set.json');
const { cases } = JSON.parse(fs.readFileSync(setPath, 'utf8'));

let passed = 0;
for (const c of cases) {
  const result = scoreTicket(c.ticket, c.context);
  const [lo, hi] = c.expectedScoreRange;
  const scoreOk = result.score >= lo && result.score <= hi;
  const verdictOk = result.verdict === c.expectedVerdict;
  const ok = scoreOk && verdictOk;
  if (ok) passed += 1;
  console.log(
    `${ok ? 'PASS' : 'FAIL'} ${c.id} (${c.name}): score ${result.score} ` +
      `(expected ${lo}-${hi}), verdict ${result.verdict} (expected ${c.expectedVerdict})`
  );
  if (!ok) {
    console.log(`  blockers: ${result.blockers.join('; ') || 'none'}`);
  }
}
console.log(`\nEval: ${passed}/${cases.length} passed`);
process.exit(passed === cases.length ? 0 : 1);

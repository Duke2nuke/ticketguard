// TicketGuard scorer — PURE logic, zero Forge imports.
// CommonJS so it runs under plain node --test and in Forge resolvers.
// No network, no AI, no invented content: every check is deterministic
// and every failure cites the field that is actually missing.

function tokenize(text) {
  return new Set(
    String(text || '')
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter(Boolean)
  );
}

function jaccard(a, b) {
  if (a.size === 0 && b.size === 0) return 0;
  let inter = 0;
  for (const t of a) if (b.has(t)) inter += 1;
  const union = new Set([...a, ...b]).size;
  return union === 0 ? 0 : inter / union;
}

// Jaccard similarity on summary + description tokens.
// Returns all candidates sorted by similarity desc, each
// { key, similarity } with similarity rounded to 3 decimals.
function findDuplicates(ticket, candidates) {
  const mine = tokenize(
    `${ticket && ticket.summary ? ticket.summary : ''} ${ticket && ticket.description ? ticket.description : ''}`
  );
  const list = Array.isArray(candidates) ? candidates : [];
  return list
    .map((c) => {
      const theirs = tokenize(`${c.summary || ''} ${c.description || ''}`);
      return { key: c.key || 'UNKNOWN', similarity: Math.round(jaccard(mine, theirs) * 1000) / 1000 };
    })
    .sort((a, b) => b.similarity - a.similarity);
}

function normaliseAC(ticket) {
  const ac = ticket ? ticket.acceptanceCriteria : undefined;
  if (Array.isArray(ac)) return ac.join('\n');
  return typeof ac === 'string' ? ac : '';
}

function isTemplateOnly(description) {
  const lines = String(description || '').split('\n');
  const substantive = lines
    .map((l) => l.trim())
    .filter((l) => l.length > 0)
    .filter((l) => !/^#{1,6}\s/.test(l))
    .filter((l) => !/^(description|summary|acceptance criteria|notes|context|steps to reproduce|expected behaviour|expected behavior):?\s*$/i.test(l))
    .join(' ')
    .trim();
  return substantive.length < 20;
}

function scoreTicket(ticket, context) {
  const t = ticket || {};
  const ctx = context || {};
  const key = t.key || 'UNKNOWN';
  const checks = [];

  // 1. has-acceptance-criteria — weight 30
  const ac = normaliseAC(t);
  const acPassed = ac.trim().length >= 20;
  checks.push({
    id: 'has-acceptance-criteria',
    label: 'Acceptance criteria present',
    passed: acPassed,
    weight: 30,
    evidence: acPassed
      ? `Jira ${key}: acceptance criteria present (${ac.trim().length} chars)`
      : `Jira ${key}: acceptance criteria missing or too short (${ac.trim().length} chars, need >= 20)`,
  });

  // 2. description-complete — weight 20
  const desc = typeof t.description === 'string' ? t.description : '';
  const descPassed = desc.trim().length >= 80 && !isTemplateOnly(desc);
  checks.push({
    id: 'description-complete',
    label: 'Description complete',
    passed: descPassed,
    weight: 20,
    evidence: desc.trim().length < 80
      ? `Jira ${key}: description too short (${desc.trim().length} chars, need >= 80)`
      : isTemplateOnly(desc)
        ? `Jira ${key}: description is template headings only, no substantive text`
        : `Jira ${key}: description complete (${desc.trim().length} chars)`,
  });

  // 3. no-duplicate — weight 15, Jaccard >= 0.8 fails
  const candidates = ctx.similarIssues || ctx.candidates || [];
  const dups = findDuplicates(t, candidates).filter((d) => d.similarity >= 0.8);
  const dupPassed = dups.length === 0;
  checks.push({
    id: 'no-duplicate',
    label: 'No duplicate ticket',
    passed: dupPassed,
    weight: 15,
    evidence: dupPassed
      ? `Jira ${key}: no duplicate at similarity >= 0.8`
      : `Jira ${key}: likely duplicate of ${dups[0].key} (similarity ${dups[0].similarity})`,
  });

  // 4. assignee-ready — weight 10
  const assigneePassed = typeof t.assignee === 'string' && t.assignee.trim().length > 0;
  checks.push({
    id: 'assignee-ready',
    label: 'Assignee set',
    passed: assigneePassed,
    weight: 10,
    evidence: assigneePassed
      ? `Jira ${key}: assignee ${t.assignee}`
      : `Jira ${key}: no assignee set`,
  });

  // 5. not-stale — weight 10, boundary: 30 days passes, 31 fails
  const days = typeof t.updatedDaysAgo === 'number' ? t.updatedDaysAgo : null;
  const stalePassed = days === null ? true : days <= 30;
  checks.push({
    id: 'not-stale',
    label: 'Recently updated',
    passed: stalePassed,
    weight: 10,
    evidence: days === null
      ? `Jira ${key}: updated date unknown — treated as fresh, not scored as stale`
      : stalePassed
        ? `Jira ${key}: last updated ${days} days ago (limit 30)`
        : `Jira ${key}: stale — last updated ${days} days ago (limit 30)`,
  });

  // 6. spec-agrees — weight 15
  // Never invent a conflict. If there is no linked spec, this check
  // passes as "skipped" — it does not fail, and it does not claim a
  // conflict exists.
  let specPassed;
  let specEvidence;
  if (ctx.confluenceConflict === true) {
    specPassed = false;
    specEvidence = `Confluence: linked spec conflicts with Jira ${key} (conflict reported by caller)`;
  } else if (t.linkedConfluence) {
    specPassed = true;
    specEvidence = `Confluence ${t.linkedConfluence}: linked spec present, no conflict reported`;
  } else {
    specPassed = true;
    specEvidence = `Jira ${key}: no linked spec — skipped, no conflict invented`;
  }
  checks.push({
    id: 'spec-agrees',
    label: 'Spec agrees with ticket',
    passed: specPassed,
    weight: 15,
    evidence: specEvidence,
  });

  const score = checks.reduce((sum, c) => sum + (c.passed ? c.weight : 0), 0);
  const verdict = score < 60 ? 'RED' : score < 80 ? 'AMBER' : 'GREEN';
  const blockers = checks.filter((c) => !c.passed).map((c) => c.label);
  const evidence = checks.map((c) => c.evidence);

  // Fix draft: one bullet per failed check (max 3 shown), naming only
  // the missing field. Never invents spec content, acceptance criteria
  // text, or a requirement that is not in the ticket.
  const fixById = {
    'has-acceptance-criteria': 'Add acceptance criteria (currently missing or under 20 chars) — state what “done” means in the ticket’s own words.',
    'description-complete': 'Expand the description to at least 80 chars of substantive text — replace template headings with the actual problem and context.',
    'no-duplicate': 'Check the likely duplicate ticket first — link it or close this one as a duplicate instead of working it twice.',
    'assignee-ready': 'Set an assignee before moving this ticket forward.',
    'not-stale': 'Confirm the ticket is still wanted — update it or close it if it is stale.',
    'spec-agrees': 'Resolve the conflict with the linked Confluence spec — update either the ticket or the spec, then re-check.',
  };
  const failed = checks.filter((c) => !c.passed);
  let fixDraft;
  if (failed.length === 0) {
    fixDraft = ['No fix needed — ticket meets all readiness checks.'];
  } else {
    fixDraft = failed.slice(0, 3).map((c) => `- ${fixById[c.id]}`);
    if (failed.length > 3) fixDraft.push(`- …and ${failed.length - 3} more blocker(s) — see the check list.`);
  }

  return { score, verdict, checks, blockers, fixDraft, evidence };
}

module.exports = { scoreTicket, findDuplicates, jaccard, tokenize };

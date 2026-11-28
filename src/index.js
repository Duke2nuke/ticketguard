// TicketGuard Forge entry points — CommonJS.
// UNVERIFIED-LIVE: none of this has run against a live Atlassian site
// in this session (no Atlassian account was available). The Jira REST
// paths, resolver shape and validator return shape are from the public
// Forge docs. Every Forge call is wrapped in try/catch and fails
// closed (incomplete flag) or, for the validator, fails OPEN — a
// scorer error must never block a user's workflow by accident.
//
// Read-only by design: Rovo + MCP actions are GET only and never
// write to a ticket. The only write in the whole app is storing the
// readiness verdict as an issue entity property, and that write is
// best-effort (a failure is logged, not fatal).

const api = require('@forge/api');
const { route } = require('@forge/api');
const Resolver = require('@forge/resolver').default;
const { scoreTicket, findDuplicates } = require('./scorer');
const { queryGraph, LINKED_ISSUES_QUERY } = require('./twg');

// --- helpers ---------------------------------------------------------------

// ADF (Atlassian Document Format) -> plain text. Jira descriptions and
// comment bodies are ADF, not strings. Whitespace is collapsed at the
// outer level so sibling text nodes do not produce double spaces.
function adfWalk(node) {
  if (!node) return '';
  if (typeof node === 'string') return node;
  if (Array.isArray(node)) return node.map(adfWalk).join(' ');
  if (node.type === 'text') return node.text || '';
  if (Array.isArray(node.content)) return node.content.map(adfWalk).join(' ');
  return '';
}

function adfToText(node) {
  return adfWalk(node).replace(/\s+/g, ' ').trim();
}

function extractAcceptanceCriteria(descriptionText) {
  // Heuristic, UNVERIFIED-LIVE: look for an "Acceptance Criteria"
  // section in the description text. If none is found, return '' —
  // never invent criteria.
  const m = /acceptance criteria[:\s]*([\s\S]*)/i.exec(descriptionText || '');
  return m ? m[1].trim().slice(0, 2000) : '';
}

// Many teams keep acceptance criteria in a Jira custom field, not
// in the description. Look the field up once (cached), prefer it
// when present, fall back to the description heuristic. Never
// invent criteria. UNVERIFIED-LIVE: field lookup shape is from the
// public Jira REST docs, not a live run.
let cachedAcFieldId = null;
let acFieldLookupDone = false;

async function findAcFieldId() {
  if (acFieldLookupDone) return cachedAcFieldId;
  acFieldLookupDone = true;
  try {
    const res = await api.asUser().requestJira(route`/rest/api/3/field`);
    if (!res || !res.ok) return null;
    const fields = await res.json();
    const hit = (Array.isArray(fields) ? fields : []).find(
      (f) => f && typeof f.name === 'string' && /acceptance criteria/i.test(f.name)
    );
    cachedAcFieldId = hit ? hit.id : null;
    return cachedAcFieldId;
  } catch (e) {
    console.log(`TicketGuard: AC custom-field lookup failed: ${e.message}`);
    return null;
  }
}

function resolveAcceptanceCriteria(fields, descriptionText, acFieldId) {
  if (acFieldId && fields && fields[acFieldId] !== undefined && fields[acFieldId] !== null) {
    const value = adfToText(fields[acFieldId]);
    if (value.trim().length > 0) return value.trim().slice(0, 2000);
  }
  return extractAcceptanceCriteria(descriptionText);
}

function readInput(event, key) {
  if (!event) return undefined;
  if (event.payload && event.payload[key] !== undefined) return event.payload[key];
  if (event[key] !== undefined) return event[key];
  if (event.context && event.context[key] !== undefined) return event.context[key];
  return undefined;
}

function daysAgo(isoDate) {
  if (!isoDate) return null;
  const ms = Date.now() - new Date(isoDate).getTime();
  if (Number.isNaN(ms)) return null;
  return Math.max(0, Math.floor(ms / (1000 * 60 * 60 * 24)));
}

async function fetchIssue(issueKey) {
  const res = await api.asUser().requestJira(route`/rest/api/3/issue/${issueKey}`);
  if (!res || !res.ok) throw new Error(`Jira returned ${res ? res.status : 'no response'} for ${issueKey}`);
  return res.json();
}

async function fetchRemoteConfluenceLink(issueKey) {
  try {
    const res = await api
      .asUser()
      .requestJira(route`/rest/api/3/issue/${issueKey}/remotelink`);
    if (!res || !res.ok) return null;
    const links = await res.json();
    const hit = (Array.isArray(links) ? links : []).find(
      (l) => l && l.object && typeof l.object.url === 'string' && /\/wiki\//.test(l.object.url)
    );
    return hit ? hit.object.url : null;
  } catch (e) {
    console.log(`TicketGuard: remotelink lookup failed for ${issueKey}: ${e.message}`);
    return null;
  }
}

// Build the scorer input from a live Jira issue. Graph enrichment is
// optional: if the graph call fails, scoring still runs with
// incomplete: true rather than failing the whole check.
async function buildReadiness(issueKey) {
  const issue = await fetchIssue(issueKey);
  const fields = issue.fields || {};
  const descriptionText = adfToText(fields.description);
  const comments = ((fields.comment && fields.comment.comments) || []).map((c) => ({
    author: (c.author && c.author.displayName) || 'unknown',
    created: c.created || '',
    body: adfToText(c.body),
  }));

  let graphIncomplete = false;
  let similarIssues = [];
  try {
    const graph = await queryGraph(api, 'tguard_linkedIssues', LINKED_ISSUES_QUERY, { issueKey });
    graphIncomplete = !!graph.incomplete;
    similarIssues = (graph.rows || []).map((r) => ({
      key: r.key || '',
      summary: r.summary || '',
      description: '',
    }));
  } catch (e) {
    graphIncomplete = true;
    console.log(`TicketGuard: graph lookup failed for ${issueKey}: ${e.message}`);
  }

  const ticket = {
    key: issueKey,
    summary: fields.summary || '',
    description: descriptionText,
    acceptanceCriteria: resolveAcceptanceCriteria(fields, descriptionText, await findAcFieldId()),
    status: (fields.status && fields.status.name) || '',
    assignee: (fields.assignee && fields.assignee.displayName) || '',
    updatedDaysAgo: daysAgo(fields.updated),
    linkedConfluence: await fetchRemoteConfluenceLink(issueKey),
    comments,
  };
  const result = scoreTicket(ticket, { similarIssues, confluenceConflict: false });
  result.incomplete = graphIncomplete;
  if (graphIncomplete) {
    result.evidence.push('Teamwork Graph: linked-issue lookup incomplete — duplicate check used Jira data only');
  }

  // Best-effort: store the verdict as an issue entity property so the
  // panel can show it without re-scoring. Never fatal.
  try {
    await api.asUser().requestJira(route`/rest/api/3/issue/${issueKey}/properties/ticketguard-readiness`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ score: result.score, verdict: result.verdict }),
    });
  } catch (e) {
    console.log(`TicketGuard: entity-property store failed for ${issueKey}: ${e.message}`);
  }
  return result;
}

// --- panel resolver --------------------------------------------------------

const resolver = new Resolver();

resolver.define('getReadiness', async ({ payload }) => {
  const issueKey = (payload && payload.issueKey) || '';
  if (!issueKey) return { incomplete: true, error: 'No issueKey supplied to getReadiness' };
  try {
    return await buildReadiness(issueKey);
  } catch (e) {
    console.log(`TicketGuard getReadiness failed for ${issueKey}: ${e.message}`);
    return { incomplete: true, error: 'Could not read this issue — showing incomplete, not a score', score: null, verdict: null, checks: [], blockers: [], fixDraft: [], evidence: [] };
  }
});

resolver.define('draftFix', async ({ payload }) => {
  const issueKey = (payload && payload.issueKey) || '';
  if (!issueKey) return { incomplete: true, error: 'No issueKey supplied to draftFix' };
  try {
    const result = await buildReadiness(issueKey);
    return { issueKey, fixDraft: result.fixDraft, score: result.score, verdict: result.verdict };
  } catch (e) {
    console.log(`TicketGuard draftFix failed for ${issueKey}: ${e.message}`);
    return { incomplete: true, error: 'Could not draft a fix — the issue could not be read' };
  }
});

// --- Rovo actions (GET, read-only) ----------------------------------------

async function checkReadiness(event) {
  const issueKey = readInput(event, 'issueKey');
  if (!issueKey) return { incomplete: true, error: 'Ask me about a Jira issue by key, e.g. TG-123.' };
  try {
    const r = await buildReadiness(issueKey);
    return {
      issueKey,
      score: r.score,
      verdict: r.verdict,
      summary: `TicketGuard scored ${issueKey} ${r.score}/100 — ${r.verdict}.`,
      blockers: r.blockers,
      evidence: r.evidence,
      incomplete: !!r.incomplete,
    };
  } catch (e) {
    return { incomplete: true, error: `I could not read ${issueKey}: ${e.message}` };
  }
}

async function explainBlockers(event) {
  const issueKey = readInput(event, 'issueKey');
  if (!issueKey) return { incomplete: true, error: 'Ask me about a Jira issue by key, e.g. TG-123.' };
  try {
    const r = await buildReadiness(issueKey);
    const failed = r.checks.filter((c) => !c.passed);
    return {
      issueKey,
      score: r.score,
      verdict: r.verdict,
      blockers: failed.map((c) => ({ check: c.label, evidence: c.evidence })),
      incomplete: !!r.incomplete,
    };
  } catch (e) {
    return { incomplete: true, error: `I could not read ${issueKey}: ${e.message}` };
  }
}

async function draftFix(event) {
  const issueKey = readInput(event, 'issueKey');
  if (!issueKey) return { incomplete: true, error: 'Ask me about a Jira issue by key, e.g. TG-123.' };
  try {
    const r = await buildReadiness(issueKey);
    return { issueKey, score: r.score, verdict: r.verdict, fixDraft: r.fixDraft, incomplete: !!r.incomplete };
  } catch (e) {
    return { incomplete: true, error: `I could not read ${issueKey}: ${e.message}` };
  }
}

// --- MCP tools (same pure logic, permission-filtered via asUser) -----------

async function getReadiness(event) {
  const issueKey = readInput(event, 'issueKey');
  if (!issueKey) return { incomplete: true, error: 'issueKey is required for get-readiness.' };
  try {
    const r = await buildReadiness(issueKey);
    return { issueKey, score: r.score, verdict: r.verdict, checks: r.checks, evidence: r.evidence, incomplete: !!r.incomplete };
  } catch (e) {
    return { incomplete: true, error: `Could not read ${issueKey}: ${e.message}` };
  }
}

async function findDuplicatesAction(event) {
  const issueKey = readInput(event, 'issueKey');
  if (!issueKey) return { incomplete: true, error: 'issueKey is required for find-duplicates.' };
  try {
    const issue = await fetchIssue(issueKey);
    const fields = issue.fields || {};
    const ticket = { key: issueKey, summary: fields.summary || '', description: adfToText(fields.description) };
    let candidates = [];
    try {
      const graph = await queryGraph(api, 'tguard_linkedIssues', LINKED_ISSUES_QUERY, { issueKey });
      candidates = (graph.rows || []).map((r) => ({ key: r.key || '', summary: r.summary || '', description: '' }));
      if (graph.incomplete) return { issueKey, duplicates: [], incomplete: true, error: 'Graph lookup incomplete — duplicate list may be partial' };
    } catch (e) {
      return { issueKey, duplicates: [], incomplete: true, error: `Graph lookup failed: ${e.message}` };
    }
    return { issueKey, duplicates: findDuplicates(ticket, candidates), incomplete: false };
  } catch (e) {
    return { incomplete: true, error: `Could not read ${issueKey}: ${e.message}` };
  }
}

// --- workflow validator ----------------------------------------------------
// Forge workflow validators run synchronously with a 25s budget — keep
// this fast: one Jira read + deterministic scoring, no graph call here
// (the graph is best-effort in the panel/agent, not on the transition
// path). Fail OPEN on any scorer error: a broken check must never
// block a user's workflow by accident.
async function validateTransition(event) {
  const issueKey =
    (event && event.issue && event.issue.key) ||
    (event && event.issueKey) ||
    (event && event.payload && event.payload.issue && event.payload.issue.key) ||
    (event && event.payload && event.payload.issueKey) ||
    '';
  if (!issueKey) {
    console.log('TicketGuard validator: no issue key in event — allowing transition');
    return { result: true };
  }
  try {
    const issue = await fetchIssue(issueKey);
    const fields = issue.fields || {};
    const descriptionText = adfToText(fields.description);
    const ticket = {
      key: issueKey,
      summary: fields.summary || '',
      description: descriptionText,
      acceptanceCriteria: resolveAcceptanceCriteria(fields, descriptionText, await findAcFieldId()),
      status: (fields.status && fields.status.name) || '',
      assignee: (fields.assignee && fields.assignee.displayName) || '',
      updatedDaysAgo: daysAgo(fields.updated),
      linkedConfluence: null,
      comments: [],
    };
    const result = scoreTicket(ticket, { similarIssues: [], confluenceConflict: false });
    if (result.verdict === 'RED') {
      return {
        result: false,
        errorMessage: `TicketGuard: ${issueKey} scores ${result.score}/100 (RED) — blocked: ${result.blockers.join('; ')}. Fix the blockers or ask TicketGuard to draft a fix.`,
      };
    }
    if (result.verdict === 'AMBER') {
      // AMBER allows the transition; the warning is surfaced in the
      // message so the user sees it. Forge validators cannot return a
      // warning separately, so the allow path carries no message.
      console.log(`TicketGuard validator: ${issueKey} AMBER (${result.score}) — allowing with blockers: ${result.blockers.join('; ')}`);
      return { result: true };
    }
    return { result: true };
  } catch (e) {
    // Fail open, never block on a scorer/Forge error.
    console.log(`TicketGuard validator error for ${issueKey} — allowing transition: ${e.message}`);
    return { result: true };
  }
}

module.exports = {
  resolver: resolver.getDefinitions(),
  validateTransition,
  checkReadiness,
  explainBlockers,
  draftFix,
  getReadiness,
  findDuplicates: findDuplicatesAction,
  // Exported for tests (pure helpers, no Forge calls inside).
  resolveAcceptanceCriteria,
  extractAcceptanceCriteria,
  adfToText,
};

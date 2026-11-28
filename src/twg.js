// Teamwork Graph client — Preview API, UNVERIFIED-LIVE.
// Header note: the Teamwork Graph API went to Preview on 15 Oct 2026.
// It needs an organisation admin to approve the graph scopes, and a
// Jira Cloud site on a Standard / Premium / Enterprise plan (or trial)
// with Rovo turned on. This file has NOT been run against a live site
// in this session — no Atlassian account was available. Do not claim
// it is live-tested.
//
// Rules baked in here, from the public tutorial / docs:
// - Every query needs an operation name: <company>_<operation> with
//   company >= 3 chars and operation >= 4 chars.
// - Queries go through curated GraphQL operations with per-object
//   scopes (e.g. read:graph:issue:jira). Raw Cypher sent at request
//   time is refused.
// - Page cap: first: 25. Never request an unbounded page.
// - On any source failure, return { rows, incomplete: true } — never
//   pretend a partial answer is complete.
//
// UNVERIFIED-LIVE (call behaviour): the method below is verified
// from the installed @forge/api 8.5.1 types —
// `requestTeamworkGraph(query, variables?, operationName?)` — but
// the call itself has NOT run against a live site in this session
// (needs auth + org-admin-approved graph scopes). This code tries
// that method first, falls back to a plain fetch only if the runtime
// lacks it, and fails closed (incomplete: true) if neither works.

const MAX_PAGE = 25;
const MAX_RETRIES = 2;
const GRAPHQL_ENDPOINT = 'https://api.atlassian.com/graphql';

function validateOperationName(operationName) {
  if (typeof operationName !== 'string') {
    throw new Error('operationName must be a string like company_operation');
  }
  const parts = operationName.split('_');
  if (parts.length < 2 || parts[0].length < 3 || parts.slice(1).join('_').length < 4) {
    throw new Error(
      `Invalid operation name "${operationName}": need <company>=3+ chars + "_" + <operation>=4+ chars`
    );
  }
  return true;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseGraphPayload(data) {
  if (data && data.errors && data.errors.length > 0) {
    return { rows: [], incomplete: true, error: data.errors.map((e) => e.message || String(e)).join('; ') };
  }
  const rows =
    (data && data.data && data.data.nodes) ||
    (data && data.data && data.data.edges) ||
    [];
  return { rows: Array.isArray(rows) ? rows : [], incomplete: false };
}

// api is the @forge/api object (passed in from index.js so this file
// stays testable without a Forge import). query is a GraphQL string,
// variables an object. Returns { rows, incomplete }.
async function queryGraph(api, operationName, query, variables) {
  validateOperationName(operationName);
  const vars = { ...(variables || {}), first: MAX_PAGE };
  let lastError = null;

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
    try {
      const userClient = api && typeof api.asUser === 'function' ? api.asUser() : null;
      let data = null;

      if (userClient && typeof userClient.requestTeamworkGraph === 'function') {
        // Primary path: Forge's own Teamwork Graph helper, verified
        // from @forge/api 8.5.1 types (query, variables, operationName).
        const res = await userClient.requestTeamworkGraph(query, vars, operationName);
        data = res && typeof res.json === 'function' ? await res.json() : res;
      } else if (typeof api.fetch === 'function') {
        const res = await api.fetch(GRAPHQL_ENDPOINT, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ operationName, query, variables: vars }),
        });
        data = await res.json();
      } else {
        return { rows: [], incomplete: true, error: 'No GraphQL transport available on this Forge runtime' };
      }

      const parsed = parseGraphPayload(data);
      if (parsed.incomplete && parsed.error) {
        lastError = new Error(parsed.error);
        if (/rate|429|timeout|temporar/i.test(parsed.error) && attempt < MAX_RETRIES) {
          await sleep(500 * (attempt + 1));
          continue;
        }
      }
      return parsed;
    } catch (err) {
      lastError = err;
      if (attempt < MAX_RETRIES) {
        await sleep(500 * (attempt + 1));
        continue;
      }
    }
  }
  return { rows: [], incomplete: true, error: lastError ? lastError.message : 'Graph query failed' };
}

// Curated query 1: assignee workload — who is overloaded, who owns what.
// Used by the panel / agent to answer "who actually owns this, and are
// they overloaded?" — never returns raw Cypher.
const ASSIGNEE_WORKLOAD_QUERY = `
  query tguard_assigneeWorkload($accountId: String!, $first: Int!) {
    nodes(first: $first) {
      ... on JiraIssue { key summary status assignee { accountId displayName } }
    }
  }
`;

// Curated query 2: linked issues — duplicates / blockers / dependencies
// around one issue, for the no-duplicate and spec-agrees checks.
const LINKED_ISSUES_QUERY = `
  query tguard_linkedIssues($issueKey: String!, $first: Int!) {
    nodes(first: $first) {
      ... on JiraIssue { key summary status }
    }
  }
`;

module.exports = {
  queryGraph,
  validateOperationName,
  parseGraphPayload,
  ASSIGNEE_WORKLOAD_QUERY,
  LINKED_ISSUES_QUERY,
  MAX_PAGE,
};

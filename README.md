# TicketGuard for Jira — Codegeist 2026

> **STATUS — v0.1 LOCAL SCAFFOLD ONLY. NOT deployed. NOT installed on
> any Jira site. NOT submitted to Devpost. NOT listed on the Atlassian
> Marketplace.** Everything below that says UNVERIFIED-LIVE has never
> run against a real Atlassian site. Do not claim otherwise.

A Rovo guardrail agent that scores whether a Jira ticket is actually
ready to work on — and blocks it moving forward until it is. It is
**not** triage or prioritisation, and **not** release blast-radius
(another Codegeist entry, ChronosMCP, already does ship-confidence).
It is a gate with cited evidence.

- **Category:** Software Teams (Codegeist 2026, $120,000 pool)
- **Bonus targets:** Best Agents (rovo:agent) + Best app with
  Atlassian MCP (rovo:mcp) + Best Teamwork Graph integration.
  One entry can win 1 grand prize + 1 bonus only.
- **Deadline:** 22 Dec 2026, 12:00pm PT = **23 Dec 2026, 01:30 IST**

## How it works

Six deterministic checks, weights sum to 100:

| Check | Weight | Fails when |
| --- | --- | --- |
| Acceptance criteria present | 30 | missing or < 20 chars |
| Description complete | 20 | < 80 chars, or template headings only |
| No duplicate ticket | 15 | Jaccard similarity >= 0.8 with another ticket |
| Assignee set | 10 | no assignee |
| Recently updated | 10 | last updated > 30 days ago |
| Spec agrees | 15 | linked Confluence spec conflicts |

Score **< 60 = RED** (transition blocked), **60–79 = AMBER**
(allowed, blockers shown), **>= 80 = GREEN** (ready). The fix draft
names only the missing field — it never invents spec content or
acceptance criteria text. If a source cannot be read, the result says
`incomplete` instead of pretending the score is complete. The
workflow validator fails **open**: a scorer error never blocks a
user's transition by accident.

## What is verified locally (28 Nov 2026, Node v24.22.1)

- `npm test` — **20/20 tests pass** (`test/scorer.test.js` 15,
  `test/index.test.js` 5). Tests run the real scorer, not a copy.
- `npm run eval` — **10/10 golden-set cases pass** (3 GREEN, 3 AMBER,
  4 RED, exact scores).
- `src/index.js` loads with the real installed `@forge/*` packages;
  all 10 exports resolve. `manifest.yml` parses as YAML (6 modules,
  8 scopes). `src/frontend/index.jsx` bundles cleanly with esbuild.
- `npm install` succeeded (209 packages). Real published versions
  installed: `@forge/api 8.5.1`, `@forge/ui 1.11.4`,
  `@forge/resolver 2.0.2`, `@forge/bridge 7.4.0`, `@forge/kvs 2.1.3`.
  Forge CLI `16.0.0` runs (`--version` → 16.0.0).
- Two real bugs were caught by loading the code against the real
  packages (not by a toy repro) and fixed: a `findDuplicates` name
  collision in `src/index.js`, and `@forge/resolver` v2 exporting its
  class as `.default`, not as the module itself.

## What is UNVERIFIED-LIVE (needs Aarambh's live site)

- `forge lint` / `forge deploy` — **not run**. `forge lint` fails in
  this sandbox with `EPERM: operation not permitted, chown
  '.../@forge/cli-nodejs/config.json.tmp-...'`, even with a custom
  `XDG_CONFIG_HOME`. This is a sandbox permission limit, not a code
  error. Run `forge lint` on Aarambh's own machine first.
- The manifest's module shapes, the Rovo prompt, the validator return
  shape, and the Teamwork Graph GraphQL field shapes — from public
  docs, never run live. The graph method name/signature
  (`requestTeamworkGraph(query, variables, operationName)`) **is**
  verified from the installed `@forge/api 8.5.1` types; the call
  itself is not.
- Acceptance-criteria lookup: prefers a Jira custom field named
  "Acceptance Criteria" (via `/rest/api/3/field`), falls back to a
  description section. Heuristic until tested on a real project.
- The frontend panel: bundles, but has never rendered in Jira.
  (`@forge/bridge` throws in plain Node — expected; it only works
  inside an Atlassian product.)
- No Marketplace listing exists. The Marketplace bonus is a stretch
  goal, not part of v0.1.

## Setup (Aarambh — needs your accounts, not done here)

Prerequisites, in order — Rovo is paid-only, so this order matters:

1. Node 22+ and `npm i -g @forge/cli` (16.0.0 verified above).
2. Free Atlassian Cloud Developer License + a Jira Cloud site on a
   **Standard or Premium trial** (Rovo needs a paid plan; the trial
   includes it). You must be **org admin** on that site — Teamwork
   Graph scopes need admin approval.
3. Register on Devpost: https://codegeist2026.devpost.com/ (no
   account was created in this session).
4. In this folder: `forge login`, then `forge create` to get a real
   app id and replace `ari:cloud:ecosystem::app/<your-app-id>` in
   `manifest.yml`. (Do NOT run `forge create` here — no Atlassian
   account was available in this session.)
5. `npm install`, then `forge deploy -e production`, then install via
   the Distribution Sharing install link. Approve the graph scopes
   as org admin.
6. `forge lint` first — see the EPERM note above; run it on your
   machine, not this sandbox.

## 3-minute demo script (for the Devpost video)

0:00 — Vague ticket on screen (no acceptance criteria, 1-line
description, no assignee, 45 days stale). Panel shows **30% RED**
— the four failed checks add up to 70 points lost.
0:40 — Ask Rovo "why is this ticket blocked?" — it cites the missing
fields and the duplicate TG-101 link.
1:20 — Hit "Draft a fix", apply the suggested acceptance criteria
and assignee in the ticket's own words.
2:00 — Panel re-scores: **90% GREEN** (only the stale check still
fails). Move the ticket forward — the transition, previously blocked
by the validator, now goes through.
2:40 — Close: "TicketGuard — ready means ready, with evidence."

The demo numbers (30% / 90%) follow the scorer's weights exactly
(30+20+10+10 = 70 points lost, then 10) — re-record them from the
live run before submitting.

## Files

- `manifest.yml` — Forge modules, scopes, app metadata
- `package.json` — deps + `test` / `eval` scripts
- `src/scorer.js` — pure deterministic scoring (zero Forge imports)
- `src/twg.js` — Teamwork Graph client (Preview API, fail-closed)
- `src/index.js` — resolver, Rovo/MCP actions, workflow validator
- `src/frontend/index.jsx` — UI Kit issue panel (native render)
- `prompts/prompt.md` — Rovo agent prompt (25 lines)
- `eval/eval-set.json` + `eval/run-eval.js` — 10-case golden set
- `test/scorer.test.js` + `test/index.test.js` — 20 tests

## Critique round (28 Nov, after first build — cons fixed)

- **Judge:** package versions were guessed (`@forge/ui ^4.0.0`
  does not exist) → fixed to real published versions via `npm view`.
- **Judge:** `npm test` script (`node --test test/`) crashed on
  Node 24 → fixed to `node --test`.
- **Sceptic:** AC only came from the description, but most teams
  keep it in a custom field → added custom-field lookup with
  description fallback, + 5 tests.
- **Sceptic:** `adfToText` produced double spaces → fixed with
  whitespace collapsing, + test.
- **Rival:** "just another triage bot / ChronosMCP clone" → README
  states the differentiation (readiness gate, not triage or
  blast-radius) and the honest limits of the fix draft.
- **Real user:** AMBER warnings are invisible at transition time
  (Forge validators return allow/block only) → documented; blockers
  surface in the panel and via Rovo instead.
- **Forge CLI 16.0.0 lint (28 Nov, on Aarambh's PC):** `forge lint`
  failed with `manifest.yml failed to parse content -
  propertyValue.startsWith is not a function`. Cause found in the
  CLI's own code (`@forge/manifest` string-resource interpolator):
  `rovo:agent` `prompt` must be a **string**, not the object form
  `prompt: {resource: agent-prompt}` from the public docs — the
  interpolator calls `.startsWith('resource:')` on it. Fixed to
  `prompt: "resource:agent-prompt;prompt.md"` (resource key +
  file relative to the `prompts/` resource dir). Re-run `forge lint`
  after pulling this fix.
- **Forge CLI 16.0.0 lint round 2 (28 Nov, on Aarambh's PC):** 9
  errors, all fixed from the CLI's own schema
  (`@forge/manifest` `manifest-schema.json`) + Atlassian docs:
  (1) the best-effort entity-property PUT in `buildReadiness`
  needed `write:jira-work` — removed instead, it was write-only
  (nothing ever read the stored verdict; the panel re-scores via
  the resolver), so no extra scope; (2) `jira:issuePanel` needs
  `icon` — added Atlassian's own example icon URL; (3) `rovo:mcp`
  forbids `description` — removed; (4) `app` forbids `name` and
  `keywords` (name lives in the `forge register` registration) —
  removed; (5) `app.rovo` wants singular `tag` plus `description`
  and `keywords`, not `tags:` — restructured, keywords moved in.
  CAREFUL: `forge register` replaced the placeholder app id in the
  local manifest — any repo push must carry the REAL id, never
  re-push the placeholder.
- **Forge CLI 16.0.0 deploy (30 Nov, on Aarambh's PC):** lint clean
  ("No issues found"), but `forge deploy` failed at bundling:
  `Can't resolve 'buffer'` from `safe-buffer`, pulled in by
  `@forge/ui` → `sha.js`. Webpack 5 no longer polyfills Node core
  modules and Forge's bundler has no `buffer` fallback. Fix: add the
  `buffer` npm package as a dependency (`npm install buffer`);
  verified with a webpack 5 target-web repro that the whole
  `@forge/ui` bundle then compiles clean, no other missing core
  module. **Deployed 30 Nov 18:46 IST** — "Deployed TicketGuard to
  the development environment", version 2.0.0. Install was still in
  progress after that (`forge install`, Jira, site
  ticketguard-dev.atlassian.net); demo ticket text is in
  `demo-tickets.md`.
- **Honest limit, not fixable here:** `forge lint` cannot run in
  this sandbox (EPERM chown). Recorded exactly above; first live
  step on Aarambh's machine.

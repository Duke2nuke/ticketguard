# TicketGuard — Devpost submission pack (Codegeist 2026)

> **STATUS — DRAFT ONLY. DO NOT SUBMIT YET.**
> Every `[FILL IN …]` below is a real gap: no install link, no video,
> no public repo, no live deploy exists yet (28 Nov 2026). Fill each
> one from a live run only — never invent a URL. The copy below is
> written so it stays true once those gaps are filled.

## 1. Devpost form fields (copy-paste ready)

**Submission name:** TicketGuard for Jira

**Tagline:** Ready means ready — a Rovo guardrail agent that scores
whether a Jira ticket is actually ready, with cited evidence, and
blocks it until it is.

**Category:** Apps for Software Teams

**Bonus prizes entered:** Best Agents (Rovo) · Best app with
Atlassian MCP · Best Teamwork Graph integration.
One entry can win at most one grand prize + one bonus prize, so
these are entries, not claimed wins.

**Team:** Solo — Aarambh Maan Shrestha (Duke2nuke)

**Installation link:** `[FILL IN — Distribution Sharing install link, after `forge deploy -e production`. Must install on a judge's test site.]`

**Demo video:** `[FILL IN — public YouTube link, under 5 minutes. See §4.]`

**Public repo:** `[FILL IN — GitHub repo URL, after push. Must match the deployed code.]`

## 2. Description (Devpost "tell us about your project")

Teams don't ship bad releases because engineers write bad code.
They ship rework because tickets go into sprint vague — no
acceptance criteria, a one-line description, no owner, a stale
date, a duplicate nobody spotted, a spec that says the opposite.

TicketGuard is a Forge guardrail agent for Jira. Open any ticket
and its panel shows a readiness score out of 100, a verdict, and
the evidence for every check — not a summary, a gate.

Six deterministic checks, weights summing to 100:

- Acceptance criteria present — 30 pts (fails if missing or < 20 chars)
- Description complete — 20 pts (fails if < 80 chars, or template headings only)
- No duplicate ticket — 15 pts (Jaccard similarity ≥ 0.8 with another ticket)
- Assignee set — 10 pts
- Recently updated — 10 pts (fails if > 30 days stale)
- Linked Confluence spec agrees — 15 pts (fails only on a real conflict;
  no linked spec means the check is skipped, never failed)

Score < 60 = RED: the workflow validator blocks the transition.
60–79 = AMBER: allowed, blockers shown. ≥ 80 = GREEN: ready.

Ask Rovo "why is this ticket blocked?" and it cites the exact
missing field, the duplicate ticket key, and the Confluence line —
never an invented requirement. "Draft a fix" names only the missing
fields; it never writes acceptance criteria or spec content for you.
If a source can't be read, the result says `incomplete` instead of
pretending the score is complete. If the scorer itself errors, the
validator fails open — it never blocks a teammate's transition by
accident.

That restraint is the point, and it's the builder's own track
record: his Guardrail-Lab cut LLM attack success from 100% to 8%
with input, tool-authorisation and output guardrails, and his eval
harness work is what this app's 10-case golden set is built on.

## 3. How it meets the Codegeist requirements

- Built on **Atlassian Forge**, runtime `nodejs24.x`.
- Integrates with **Jira** (issue panel, workflow validator, REST
  reads as the invoking user, so permission-filtered), **Confluence**
  (linked-spec check), **Rovo** (`rovo:agent` with three GET actions),
  **Atlassian MCP** (`rovo:mcp` exposing two tools), and the
  **Teamwork Graph** (curated queries for duplicates, owners and
  workload — see §5).
- One category only: Apps for Software Teams.
- No egress, no outside service, no paid AI calls: the agent runs
  on Rovo / Forge. Runs on Atlassian by design.

**Built with:** Forge, Node.js 24, Rovo, Atlassian MCP,
Teamwork Graph (Preview), Jira REST API, UI Kit (native render).

## 4. Demo video script (under 5 min, record from the live site)

Record this only after a live install — re-record the numbers
from the live run, don't reuse the local ones as footage.

- 0:00 — Vague ticket on screen: no acceptance criteria, 1-line
  description, no assignee, 45 days stale. Panel shows **30% RED**.
- 0:40 — Rovo chat: "Why is this ticket blocked?" It cites the
  missing fields and the duplicate link.
- 1:20 — "Draft a fix", then apply the suggested acceptance
  criteria and assignee in the ticket's own words.
- 2:00 — Panel re-scores: **90% GREEN** (only the stale check
  still fails). The transition that was blocked now goes through.
- 2:40 — Close: "TicketGuard — ready means ready, with evidence."

Locally verified numbers behind that script (not footage):
30% = 70 points lost (AC 30 + description 20 + assignee 10 +
stale 10); 90% = only stale 10 lost. If the live run scores
differently, change the script to match the live run.

**Screenshots to attach:** panel RED, Rovo answer with citations,
panel GREEN after the fix, validator block message on transition.

## 5. Bonus-prize write-ups (paste into the bonus fields)

**Best Agents — Rovo/Assignable agents.**
Module `rovo:agent`, key `ticketguard-agent`, name TicketGuard.
Three GET actions: `check-readiness` ("What is the readiness score
and verdict for this Jira issue?"), `explain-blockers` ("Why is
this Jira issue blocked, and what is the evidence?"),
`draft-fix` ("What concrete fix would make this issue ready,
naming only the missing fields?"). All read-only; the agent
proposes, a human decides and edits. Conversation starters in
`manifest.yml` and the 25-line prompt in `prompts/prompt.md`
(10 rules: cite every claim, say `incomplete` when a source
fails, never invent criteria or spec content, never write).

**Best app with Atlassian MCP.**
Module `rovo:mcp`, key `ticketguard-mcp`, name TicketGuard MCP.
Two tools: `get-readiness` (issueKey required — score, verdict
and check evidence for one issue) and `find-duplicates`
(issueKey required — likely duplicates by text similarity).
Both run as the invoking user (`api.asUser()`), so no tool can
read anything the caller can't already see in Jira. Enable in
the site admin: Connected apps → TicketGuard → Tools.

**Best Teamwork Graph integration.**
`src/twg.js` reads the graph through curated GraphQL queries
(per-object scopes `read:graph:issue:jira`,
`read:graph:issue-comment:jira`, `read:graph:user:atlassian`,
`read:graph:team:atlassian`), page cap `first: 25`, retries with
backoff, and returns `incomplete: true` instead of a fake
complete answer when a source fails. Used for duplicate
candidates, assignee workload, and who is involved in a ticket.
Needs an org admin to approve the graph scopes on install.
Graph method verified from the installed `@forge/api 8.5.1`
types (`requestTeamworkGraph`); the call itself is
UNVERIFIED-LIVE until run on a real site.

## 6. Testing / evidence (paste into Devpost, keep honest)

Locally verified 28 Nov 2026, Node v24.22.1:

- `npm test` — **20/20 pass** (15 scorer + 5 resolver/AC tests).
- `npm run eval` — **10/10 golden-set cases pass** (3 GREEN, 3 AMBER,
  4 RED; exact scores 100, 100, 90 / 70, 70, 75 / 50, 45, 45, 50).
- `src/index.js` loads against the real installed `@forge/*`
  packages; `manifest.yml` parses as YAML; the panel bundles
  cleanly with esbuild.
- `npm install` succeeded (209 packages): `@forge/api 8.5.1`,
  `@forge/ui 1.11.4`, `@forge/resolver 2.0.2`, `@forge/kvs 2.1.3`.
  Forge CLI `16.0.0` runs.

Not claimed: no live deploy, no live lint pass, no judge install
test yet. See §7.

## 7. Pre-submit checklist (all must be true before submitting)

- [ ] `forge lint` passes on Aarambh's own machine (it fails in
  this sandbox with an EPERM chown error — a sandbox limit, not
  a code error — so lint has never passed anywhere yet).
- [ ] `app.rovo` shape in `manifest.yml` re-checked against the
  27 Nov 2026 Forge changelog (new `app.rovo` metadata required
  from 5 Jan 2027 for `rovo:mcp` apps) — lint is the decider.
- [ ] `forge deploy -e production` succeeds; Distribution set to
  Sharing (not "within organization"); install link tested from
  a fresh site by someone other than the builder.
- [ ] App installs on a Standard/Premium trial site with Rovo on;
  graph scopes approved by the org admin.
- [ ] Demo video recorded from that live install, public on
  YouTube, under 5 minutes, numbers matching the live run.
- [ ] Public GitHub repo pushed; repo code matches the deployed build.
- [ ] All `[FILL IN …]` fields in §1 replaced with real links.
- [ ] Devpost fields pasted from §§2–3, bonus fields from §5,
  testing from §6 — with nothing added that wasn't verified live.
- [ ] Submitted before **22 Dec 2026, 12:00pm PT (23 Dec, 01:30 IST)**.

## 8. Files in this project

- `manifest.yml` — Forge modules, scopes, app metadata
- `package.json` — deps + `test` / `eval` scripts
- `src/scorer.js` — pure deterministic scoring (zero Forge imports)
- `src/twg.js` — Teamwork Graph client (Preview API, fail-closed)
- `src/index.js` — resolver, Rovo/MCP actions, workflow validator
- `src/frontend/index.jsx` — UI Kit issue panel (native render)
- `prompts/prompt.md` — Rovo agent prompt (25 lines)
- `eval/eval-set.json` + `eval/run-eval.js` — 10-case golden set
- `test/scorer.test.js` + `test/index.test.js` — 20 tests
- `README.md` — full status, setup, critique round
- `DEVPOST.md` — this pack

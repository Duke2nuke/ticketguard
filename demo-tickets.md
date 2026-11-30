# TicketGuard demo tickets — copy-paste text for the live Jira project

Use these exact values when creating the demo project. Expected scores are
computed from `src/scorer.js`, not from the video script — read the stale
note before recording.

## 0. Project setup (do after `forge install`)

1. In Jira, create a project named **TicketGuard Demo** (any template; the
   key will be something like TG — use the real key the site assigns).
2. Add the validator to a transition: Project settings → Workflows → edit the
   workflow → on the **To Do → In Progress** transition, add validator
   **"TicketGuard readiness validator"**. This is what blocks a RED ticket
   from moving forward and lets a GREEN one through.
3. Open any ticket in the project — the **TicketGuard** panel shows in the
   issue view.

## 1. The vague ticket (RED)

Create one ticket with exactly this:

- **Summary:** `Fix login issue`
- **Description:** `Login is broken.`
- **Acceptance Criteria field:** leave empty. (If the project has no
  Acceptance Criteria field, leave it — the scorer reads it as missing.
  If Jira asks you to add the field to the screen first, add it, then
  leave it blank for this ticket.)
- **Assignee:** none
- **Linked Confluence page:** none

Expected live score: **40, RED**

| Check | Weight | Result |
|---|---|---|
| Acceptance criteria present | 30 | fail — empty |
| Description complete | 20 | fail — 16 chars, need ≥ 80 |
| No duplicate ticket | 15 | pass — nothing similar yet |
| Assignee set | 10 | fail — none |
| Recently updated | 10 | pass — fresh ticket |
| Spec agrees | 15 | pass — no linked spec, skipped |

**Stale note — read this:** the video script says 30% and "45 days stale",
but a freshly created ticket cannot be 45 days stale — Jira sets the
updated date itself and it cannot be backdated. So live, the vague ticket
scores **40**, not 30. That is still RED, the validator still blocks it,
and the arc is the same. **Use the live number in the video**, never the
script's 30.

## 2. The fix (same ticket, edit it)

Edit the same ticket:

- **Description — replace with:**
  `Users on the login page see "Something went wrong" after submitting correct credentials. Reproduced on Chrome and Firefox. Expected: a successful login redirects to the dashboard.`
- **Acceptance Criteria — add:**
  `1. Valid credentials log the user in and redirect to the dashboard. 2. A wrong password shows "Incorrect password".`
- **Assignee:** set to yourself (Aarambh).

Expected live score: **100, GREEN**. Every check passes, including stale
(the ticket is fresh) and spec (still no linked spec — skipped, not failed).
Now move the ticket To Do → In Progress: the transition that was blocked
goes through.

## 3. Optional: show the duplicate check (separate ticket)

Only if the video needs it. Create a second ticket with the **identical**
summary and description as the vague ticket (`Fix login issue` /
`Login is broken.`). Similarity is 1.0, so the duplicate check fails
(−15) and Rovo can cite the duplicate key. Do this after the main arc,
so it does not change the 40 → 100 numbers above.

## 4. What to check live before recording

- Panel shows 40 RED on the vague ticket, with the three failed checks
  named (acceptance criteria, description, assignee).
- "Draft a fix" names only the missing fields — it must not invent
  acceptance criteria text.
- After the fix, panel shows 100 GREEN and the transition goes through.
- Ask Rovo "why is this ticket blocked?" on the vague ticket — it should
  cite the missing fields by name.

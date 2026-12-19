// TicketGuard Jira issue panel — Forge UI Kit (render: native).
// No JSX on purpose: live console 19 Dec 2026 showed
// "Uncaught ReferenceError: React is not defined" from the JSX
// transform in the Forge bundle, panel stuck on skeleton.
// React.createElement keeps the React binding explicit.
// Verdict is always a WORD (RED / AMBER / GREEN), never colour alone.
import React, { useEffect, useState } from 'react';
import ForgeReconciler, { Text, Heading, Button, useProductContext } from '@forge/react';
import { invoke } from '@forge/bridge';

const h = React.createElement;
const F = React.Fragment;

const App = () => {
  const context = useProductContext();
  const issueKey =
    (context && context.extension && context.extension.issue && context.extension.issue.key) || '';
  const [readiness, setReadiness] = useState(null);
  const [fix, setFix] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!issueKey) return;
    invoke('getReadiness', { issueKey })
      .then((result) => {
        if (result && result.incomplete && result.score === null) {
          setError(result.error || 'TicketGuard could not read this issue yet.');
        } else {
          setReadiness(result);
        }
      })
      .catch((e) => setError(`TicketGuard could not read this issue: ${e.message}`));
  }, [issueKey]);

  const onDraftFix = async () => {
    try {
      const result = await invoke('draftFix', { issueKey });
      if (result && result.incomplete) {
        setError(result.error || 'Could not draft a fix.');
      } else {
        setFix(result);
      }
    } catch (e) {
      setError(`Could not draft a fix: ${e.message}`);
    }
  };

  if (!issueKey) {
    return h(Text, null, 'TicketGuard: no issue key available for this panel.');
  }

  if (error && !readiness) {
    return h(
      F,
      null,
      h(Heading, { size: 'medium' }, `TicketGuard — ${issueKey}`),
      h(Text, null, `Readiness: incomplete. ${error}`)
    );
  }

  if (!readiness) {
    return h(
      F,
      null,
      h(Heading, { size: 'medium' }, `TicketGuard — ${issueKey}`),
      h(Text, null, 'Checking readiness…')
    );
  }

  const verdictNote =
    readiness.verdict === 'RED'
      ? ' (blocked — fix the blockers below before moving this ticket forward)'
      : readiness.verdict === 'AMBER'
        ? ' (usable, but has blockers worth fixing)'
        : ' (ready to work on)';

  const children = [
    h(Heading, { key: 'title', size: 'medium' }, `TicketGuard — ${issueKey}`),
    h(
      Text,
      { key: 'score' },
      `Score: ${readiness.score}/100 — Verdict: ${readiness.verdict}${verdictNote}`
    ),
  ];

  if (readiness.incomplete) {
    children.push(
      h(
        Text,
        { key: 'partial' },
        'Note: one source could not be read — this score is partial, not complete.'
      )
    );
  }

  children.push(h(Heading, { key: 'checks-h', size: 'small' }, 'Checks'));
  (readiness.checks || []).forEach((check) => {
    children.push(
      h(
        Text,
        { key: check.id },
        `${check.passed ? 'PASS' : 'FAIL'} — ${check.label} (${check.weight} pts). ${check.evidence}`
      )
    );
  });

  if (readiness.blockers && readiness.blockers.length > 0) {
    children.push(h(Heading, { key: 'blockers-h', size: 'small' }, 'Blockers'));
    readiness.blockers.forEach((blocker) => {
      children.push(h(Text, { key: blocker }, `• ${blocker}`));
    });
  }

  children.push(h(Button, { key: 'draft-btn', onClick: onDraftFix }, 'Draft a fix'));

  const fixLines = fix ? fix.fixDraft || [] : readiness.fixDraft || null;
  if (fixLines) {
    children.push(h(Heading, { key: 'fix-h', size: 'small' }, 'Fix draft'));
    fixLines.forEach((line) => {
      children.push(h(Text, { key: line }, line));
    });
  }

  return h(F, null, children);
};

ForgeReconciler.render(h(App));

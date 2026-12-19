// TicketGuard Jira issue panel — Forge UI Kit (render: native).
// Migrated 19 Dec 2026 from legacy @forge/ui (UI Kit 1, unsupported
// since Feb 2025, panel stuck on loading skeleton live) to
// @forge/react. Verdict is always shown as a WORD (RED / AMBER /
// GREEN), never by colour alone.
import React, { useEffect, useState } from 'react';
import ForgeReconciler, { Text, Heading, Button, useProductContext } from '@forge/react';
import { invoke } from '@forge/bridge';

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
    return <Text>TicketGuard: no issue key available for this panel.</Text>;
  }

  if (error && !readiness) {
    return (
      <>
        <Heading size="medium">{`TicketGuard — ${issueKey}`}</Heading>
        <Text>{`Readiness: incomplete. ${error}`}</Text>
      </>
    );
  }

  if (!readiness) {
    return (
      <>
        <Heading size="medium">{`TicketGuard — ${issueKey}`}</Heading>
        <Text>Checking readiness…</Text>
      </>
    );
  }

  const verdictNote =
    readiness.verdict === 'RED'
      ? ' (blocked — fix the blockers below before moving this ticket forward)'
      : readiness.verdict === 'AMBER'
        ? ' (usable, but has blockers worth fixing)'
        : ' (ready to work on)';

  return (
    <>
      <Heading size="medium">{`TicketGuard — ${issueKey}`}</Heading>
      <Text>{`Score: ${readiness.score}/100 — Verdict: ${readiness.verdict}${verdictNote}`}</Text>
      {readiness.incomplete ? (
        <Text>Note: one source could not be read — this score is partial, not complete.</Text>
      ) : null}
      <Heading size="small">Checks</Heading>
      {(readiness.checks || []).map((check) => (
        <Text key={check.id}>
          {`${check.passed ? 'PASS' : 'FAIL'} — ${check.label} (${check.weight} pts). ${check.evidence}`}
        </Text>
      ))}
      {readiness.blockers && readiness.blockers.length > 0 ? (
        <>
          <Heading size="small">Blockers</Heading>
          {readiness.blockers.map((blocker) => (
            <Text key={blocker}>{`• ${blocker}`}</Text>
          ))}
        </>
      ) : null}
      <Button onClick={onDraftFix}>Draft a fix</Button>
      {fix ? (
        <>
          <Heading size="small">Fix draft</Heading>
          {(fix.fixDraft || []).map((line) => (
            <Text key={line}>{line}</Text>
          ))}
        </>
      ) : null}
      {readiness.fixDraft && !fix ? (
        <>
          <Heading size="small">Fix draft</Heading>
          {readiness.fixDraft.map((line) => (
            <Text key={line}>{line}</Text>
          ))}
        </>
      ) : null}
    </>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

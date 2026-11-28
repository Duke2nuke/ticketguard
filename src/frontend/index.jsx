// TicketGuard Jira issue panel — Forge UI Kit (render: native).
// No Custom UI, no external images. Verdict is always shown as a
// WORD (RED / AMBER / GREEN) as well as text emphasis, never by
// colour alone.
import ForgeUI, {
  render,
  Fragment,
  Text,
  Heading,
  Button,
  useProductContext,
  useState,
  useEffect,
} from '@forge/ui';
import { invoke } from '@forge/bridge';

const App = () => {
  const context = useProductContext();
  const issueKey =
    (context && context.extension && context.extension.issue && context.extension.issue.key) || '';
  const [readiness, setReadiness] = useState(null);
  const [fix, setFix] = useState(null);
  const [error, setError] = useState(null);

  useEffect(async () => {
    if (!issueKey) return;
    try {
      const result = await invoke('getReadiness', { issueKey });
      if (result && result.incomplete) {
        setError(result.error || 'TicketGuard could not read this issue yet.');
        setReadiness(null);
      } else {
        setReadiness(result);
      }
    } catch (e) {
      setError(`TicketGuard could not read this issue: ${e.message}`);
    }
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
    return (
      <Fragment>
        <Text>TicketGuard: no issue key available for this panel.</Text>
      </Fragment>
    );
  }

  if (error && !readiness) {
    return (
      <Fragment>
        <Heading size="medium">TicketGuard — {issueKey}</Heading>
        <Text>Readiness: incomplete. {error}</Text>
      </Fragment>
    );
  }

  if (!readiness) {
    return (
      <Fragment>
        <Heading size="medium">TicketGuard — {issueKey}</Heading>
        <Text>Checking readiness…</Text>
      </Fragment>
    );
  }

  return (
    <Fragment>
      <Heading size="medium">TicketGuard — {issueKey}</Heading>
      <Text>
        Score: {readiness.score}/100 — Verdict: {readiness.verdict}
        {readiness.verdict === 'RED'
          ? ' (blocked — fix the blockers below before moving this ticket forward)'
          : readiness.verdict === 'AMBER'
            ? ' (usable, but has blockers worth fixing)'
            : ' (ready to work on)'}
      </Text>
      {readiness.incomplete ? (
        <Text>Note: one source could not be read — this score is partial, not complete.</Text>
      ) : null}
      <Heading size="small">Checks</Heading>
      {readiness.checks.map((check) => (
        <Text key={check.id}>
          {check.passed ? 'PASS' : 'FAIL'} — {check.label} ({check.weight} pts). {check.evidence}
        </Text>
      ))}
      {readiness.blockers && readiness.blockers.length > 0 ? (
        <Fragment>
          <Heading size="small">Blockers</Heading>
          {readiness.blockers.map((blocker) => (
            <Text key={blocker}>• {blocker}</Text>
          ))}
        </Fragment>
      ) : null}
      <Button text="Draft a fix" onClick={onDraftFix} />
      {fix ? (
        <Fragment>
          <Heading size="small">Fix draft</Heading>
          {fix.fixDraft.map((line) => (
            <Text key={line}>{line}</Text>
          ))}
        </Fragment>
      ) : null}
      {readiness.fixDraft && !fix ? (
        <Fragment>
          <Heading size="small">Fix draft</Heading>
          {readiness.fixDraft.map((line) => (
            <Text key={line}>{line}</Text>
          ))}
        </Fragment>
      ) : null}
    </Fragment>
  );
};

export const run = render(<App />);

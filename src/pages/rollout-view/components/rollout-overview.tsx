import Age from '@/components/age';
import DefinitionList from '@/components/definition-list';
import LoadError, { errorMessage } from '@/components/error/components/load-error';
import { useNotifications } from '@/hooks/use-notifications';
import { useGitPull } from '@/pages/git/api/git-pull';
import {
  type RolloutPreview,
  type RolloutProblem,
  rolloutErrorMessage,
  isRefusal,
  startRollout,
  useRolloutList,
} from '@/pages/rollout-list/api/rollouts';
import {
  Alert,
  Box,
  Button,
  Container,
  CopyToClipboard,
  ExpandableSection,
  Header,
  Link,
  SpaceBetween,
  StatusIndicator,
} from '@cloudscape-design/components';
import routing from '@routing';
import { useState } from 'react';
import { Link as RouterLink, useNavigate } from 'react-router';
import { agentReport, problemText } from './agent-report';
import ChangeGroups, { HostDifferences } from './change-groups';
import StepOrderTable from './step-order-table';

type Props = {
  preview?: RolloutPreview;
  receivedAt?: number;
  isLoading: boolean;
  error?: unknown;
  onCheck: () => void;
};

function Problems({ problems }: { problems: RolloutProblem[] }) {
  return (
    <ul style={{ margin: 0, paddingInlineStart: 20 }}>
      {problems.map((problem, index) => (
        <li
          key={index}
          style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}
        >
          {problemText(problem)}
        </li>
      ))}
    </ul>
  );
}

/** "HANGUP; a new process runs 5s, within 2m" — only when it is the same for every update. */
function commonSettings(preview: RolloutPreview): string | undefined {
  const settings = new Set(
    preview.steps
      .filter((step) => step.type === 'UPDATE' && step.effect !== 'SKIP')
      .map((step) => [step.activate, step.verify].filter(Boolean).join('; ')),
  );
  return settings.size > 1 ? 'differ, see the order' : [...settings][0];
}

type FactsProps = { preview: RolloutPreview; receivedAt: number; onCheck: () => void };

function Facts({ preview, receivedAt, onCheck }: FactsProps) {
  const apps = new Set(preview.steps.map((step) => step.appName).filter(Boolean));
  const hosts = new Set(preview.steps.map((step) => step.host).filter(Boolean));
  const skipped = preview.steps.filter((step) => step.effect === 'SKIP').length;
  const updates = commonSettings(preview);
  return (
    <Container>
      <DefinitionList
        columns={2}
        ariaLabel="Rollout"
        termWidth="110px"
        items={[
          { label: 'Will do', value: preview.summary || 'nothing' },
          { label: 'Apps', value: `${apps.size} on ${hosts.size} ${hosts.size === 1 ? 'host' : 'hosts'}` },
          { label: 'Skipped', value: skipped === 0 ? 'none' : `${skipped} ${skipped === 1 ? 'step' : 'steps'}` },
          ...(updates ? [{ label: 'Updates', value: updates }] : []),
          { label: 'Commit', value: `${preview.head.commit.slice(0, 7)} ${preview.head.shortMessage}` },
          {
            label: 'Checked',
            value: (
              <>
                <Age since={receivedAt} /> <Link onFollow={onCheck}>Check again</Link>
              </>
            ),
          },
        ]}
      />
    </Container>
  );
}

function NotReady({ preview, onCheck }: { preview: RolloutPreview; onCheck: () => void }) {
  const { trigger, isMutating } = useGitPull();
  const notify = useNotifications((state) => state.add);

  async function pull() {
    try {
      await trigger();
      onCheck();
    } catch (error) {
      notify({
        id: 'rollout-pull',
        type: 'error',
        header: 'Pull failed',
        content: rolloutErrorMessage(error),
        statusIconAriaLabel: 'error',
      });
    }
  }

  return (
    <Alert
      type="error"
      header="Cannot run"
      action={
        <SpaceBetween
          direction="horizontal"
          size="xs"
        >
          {preview.needsPull && (
            <Button
              onClick={pull}
              loading={isMutating}
            >
              Pull from Git
            </Button>
          )}
          <CopyToClipboard
            variant="button"
            copyButtonText="Copy for the agent"
            textToCopy={agentReport(preview)}
            copySuccessText="Copied"
            copyErrorText="Could not copy"
          />
        </SpaceBetween>
      }
    >
      <Problems problems={preview.problems} />
    </Alert>
  );
}

/** The request may have reached the operator: "not started" would be a guess, and a second run a mistake. */
function UnknownStart({ error }: { error: unknown }) {
  const active = useRolloutList().data?.active;
  return (
    <Alert
      type="warning"
      header="It is not known whether the run has started"
    >
      {rolloutErrorMessage(error)}{' '}
      {active ? (
        <>
          Running now: <RouterLink to={routing.rolloutRun.replace(':runId', active.runId)}>{active.title}</RouterLink>
        </>
      ) : (
        <>
          Look for it in <RouterLink to={routing.rollouts}>Rollouts</RouterLink> before you run anything again.
        </>
      )}
    </Alert>
  );
}

function RunButton({ preview }: { preview: RolloutPreview }) {
  const navigate = useNavigate();
  const [isStarting, setStarting] = useState(false);
  const [error, setError] = useState<unknown>();

  async function run() {
    setStarting(true);
    setError(undefined);
    try {
      const { run: started } = await startRollout(preview.previewId ?? '');
      navigate(routing.rolloutRun.replace(':runId', started.runId));
    } catch (failure) {
      setError(failure);
      setStarting(false);
    }
  }

  return (
    <SpaceBetween size="m">
      {error !== undefined &&
        (isRefusal(error) ? (
          <Alert
            type="error"
            header="Not started"
          >
            {rolloutErrorMessage(error)}
          </Alert>
        ) : (
          <UnknownStart error={error} />
        ))}
      <Button
        variant="primary"
        loading={isStarting}
        disabled={!preview.ready || !preview.previewId || error !== undefined}
        onClick={run}
      >
        {preview.summary ? `Run: ${preview.summary}` : 'Nothing to run'}
      </Button>
    </SpaceBetween>
  );
}

/**
 * One page to read from top to bottom: facts, what is unusual, what changes, in what order, and Run
 * after all of it. Nothing else is next to Run.
 */
export default function RolloutOverview({ preview, receivedAt, isLoading, error, onCheck }: Props) {
  if (error !== undefined) {
    return (
      <LoadError
        error={error}
        onRetry={onCheck}
        resource="the preview"
      >
        {rolloutErrorMessage(error) || errorMessage(error)}
      </LoadError>
    );
  }
  if (isLoading || !preview) {
    return <StatusIndicator type="loading">Checking every app of the rollout</StatusIndicator>;
  }

  return (
    <SpaceBetween size="l">
      {preview.steps.length > 0 && (
        <Facts
          preview={preview}
          receivedAt={receivedAt ?? preview.checkedAt}
          onCheck={onCheck}
        />
      )}
      {preview.problems.length > 0 && (
        <NotReady
          preview={preview}
          onCheck={onCheck}
        />
      )}
      {preview.uncommitted.length > 0 && (
        <Alert
          type="warning"
          header="The working copy has changes that are not in git"
        >
          They are sent as they are now: {preview.uncommitted.join(', ')}
        </Alert>
      )}
      {preview.warnings.length > 0 && (
        <Alert type="warning">
          <Problems problems={preview.warnings} />
        </Alert>
      )}

      <HostDifferences changes={preview.changes} />

      {preview.steps.length > 0 && (
        <SpaceBetween size="l">
          <Container
            header={
              <Header
                variant="h2"
                description="Equal changes of different hosts are shown once."
              >
                What changes
              </Header>
            }
          >
            <ChangeGroups
              changes={preview.changes}
              steps={preview.steps}
              isIncomplete={!preview.ready}
            />
          </Container>

          <Container
            header={
              <Header
                variant="h2"
                description="One step after another; the first failure stops the run. Only the process is verified, not the app itself."
              >
                Order
              </Header>
            }
          >
            <StepOrderTable
              steps={preview.steps}
              problems={preview.problems}
            />
          </Container>

          <ExpandableSection headerText="Full check of every app">
            <SpaceBetween size="m">
              {preview.checks.map((check) => (
                <div key={check.appName}>
                  <Box variant="h4">
                    {check.appName} on {check.host}
                  </Box>
                  <pre style={{ margin: 0, overflowX: 'auto', fontSize: 12 }}>{check.text || 'No changes'}</pre>
                </div>
              ))}
            </SpaceBetween>
          </ExpandableSection>

          <RunButton
            key={preview.previewId}
            preview={preview}
          />
        </SpaceBetween>
      )}
      {preview.steps.length === 0 && (
        <Box>
          <Button onClick={onCheck}>Check again</Button>
        </Box>
      )}
    </SpaceBetween>
  );
}

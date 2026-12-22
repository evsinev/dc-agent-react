import DefinitionList from '@/components/definition-list';
import LoadError from '@/components/error/components/load-error';
import { useDocumentTitle } from '@/hooks/use-document-title';
import {
  type RolloutRun,
  type RolloutRunResponse,
  type UnfinishedService,
  continueRollout,
  isActive,
  resumeRollout,
  rolloutErrorMessage,
  stopRollout,
  useRolloutRun,
} from '@/pages/rollout-list/api/rollouts';
import RunStatusIndicator from '@/pages/rollout-list/components/run-status-indicator';
import type { OneOffState } from '@/pages/rollout-one-off';
import { oneOffLink } from '@/pages/rollout-one-off/one-off-link';
import ChangeGroups from '@/pages/rollout-view/components/change-groups';
import YamlView from '@/pages/rollout-view/components/yaml-view';
import {
  Alert,
  Button,
  Container,
  CopyToClipboard,
  ExpandableSection,
  Header,
  SpaceBetween,
  StatusIndicator,
  Tabs,
} from '@cloudscape-design/components';
import routing from '@routing';
import { useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import RunSteps from './components/run-steps';

function progressOf(run: RolloutRun): string {
  const current = run.steps.findIndex((step) => step.status === 'RUNNING' || step.status === 'PAUSED');
  return `Step ${Math.max(0, current) + 1} of ${run.steps.length}`;
}

type ResultProps = {
  run: RolloutRun;
  unfinished: UnfinishedService[];
  onResume: () => void;
  isResuming: boolean;
};

function Result({ run, unfinished, onResume, isResuming }: ResultProps) {
  if (run.status === 'DONE') {
    return (
      <Alert
        type="success"
        header="Done"
      >
        {run.message}
      </Alert>
    );
  }
  const header = {
    FAILED: 'Failed, the rest was not started',
    STOPPED: 'Stopped by you, the rest was not started',
    INTERRUPTED: 'Interrupted by a restart of the operator',
  }[run.status as 'FAILED' | 'STOPPED' | 'INTERRUPTED'];
  return (
    <Alert
      type={run.status === 'STOPPED' ? 'warning' : 'error'}
      header={header}
      action={
        <Button
          onClick={onResume}
          loading={isResuming}
        >
          Preview the rest
        </Button>
      }
    >
      {run.message}
      {unfinished.map((service) => (
        <div key={`${service.host} ${service.serviceName}`}>
          <Link to={serviceLink(service)}>
            {service.serviceName} on {service.host}
          </Link>{' '}
          {service.stopped ? 'may be stopped by this run' : 'may run with the files it had before'}
        </div>
      ))}
    </Alert>
  );
}

function serviceLink({ host, serviceName }: UnfinishedService): string {
  return routing.service
    .replace(':host', encodeURIComponent(host))
    .replace(':serviceName', encodeURIComponent(serviceName));
}

/** One run, live or from the history. */
export default function RolloutRunPage() {
  const { runId = '' } = useParams();
  const navigate = useNavigate();
  const { data, error, isLoading, mutate } = useRolloutRun(runId);
  const [action, setAction] = useState<string>();
  const [actionError, setActionError] = useState<string>();
  const lastAct = useRef(0);
  const run = data?.run;
  useDocumentTitle(run ? `Run: ${run.title}` : 'Run');

  /** The returned function ends the action; a late answer must not touch what was pressed since. */
  function begin(kind: string): (failed?: string) => void {
    lastAct.current += 1;
    const current = lastAct.current;
    setAction(kind);
    setActionError(undefined);
    return (failed) => {
      if (current === lastAct.current) {
        setAction(undefined);
        setActionError(failed);
      }
    };
  }

  async function act(kind: string, call: () => Promise<RolloutRunResponse>) {
    const end = begin(kind);
    let failed: string | undefined;
    try {
      // not mutate(call()): until its answer comes, SWR would drop what polling has got
      await call();
    } catch (failure) {
      failed = rolloutErrorMessage(failure);
    }
    end(failed);
    await mutate();
  }

  function openOneOff(yaml: string) {
    const state: OneOffState = { yaml };
    navigate(routing.rolloutOneOff, { state });
  }

  async function resume() {
    const end = begin('resume');
    try {
      const { yaml } = await resumeRollout(runId);
      if (yaml) {
        openOneOff(yaml);
        return;
      }
      end(
        'No steps of this run are left. This says nothing about the services now: check them again with New preview.',
      );
    } catch (failure) {
      end(rolloutErrorMessage(failure));
    }
  }

  if (!run) {
    return isLoading ? (
      <StatusIndicator type="loading">Loading the run</StatusIndicator>
    ) : (
      <LoadError
        error={error}
        onRetry={() => mutate()}
        resource="the run"
      >
        {rolloutErrorMessage(error)}
      </LoadError>
    );
  }

  const active = isActive(run.status);
  return (
    <SpaceBetween size="l">
      <Header
        variant="h1"
        description={run.summary}
        actions={
          active ? (
            <Button
              onClick={() => act('stop', () => stopRollout(runId))}
              loading={action === 'stop'}
            >
              Stop
            </Button>
          ) : (
            <SpaceBetween
              direction="horizontal"
              size="xs"
            >
              <CopyToClipboard
                variant="button"
                copyButtonText="Copy link"
                textToCopy={oneOffLink(run.yaml)}
                copySuccessText="Link to this YAML copied"
                copyErrorText="Could not copy"
              />
              <Button
                onClick={() =>
                  run.name
                    ? navigate(routing.rollout.replace(':name', encodeURIComponent(run.name)))
                    : openOneOff(run.yaml)
                }
              >
                New preview
              </Button>
            </SpaceBetween>
          )
        }
      >
        {run.title}
      </Header>

      {error && (
        <Alert
          type="warning"
          header="The operator does not answer"
          action={<Button onClick={() => mutate()}>Retry</Button>}
        >
          The run may be going on; this page shows the last known state. {rolloutErrorMessage(error)}
        </Alert>
      )}
      {actionError && <Alert type="error">{actionError}</Alert>}
      {!active && (
        <Result
          run={run}
          unfinished={data.unfinished}
          onResume={resume}
          isResuming={action === 'resume'}
        />
      )}

      <Container>
        <DefinitionList
          columns={2}
          ariaLabel="Run"
          termWidth="110px"
          items={[
            {
              label: 'Status',
              value: (
                <>
                  <RunStatusIndicator status={run.status} /> {active && progressOf(run)}
                </>
              ),
            },
            {
              label: 'Source',
              value: run.name ? (
                <Link to={routing.rollout.replace(':name', encodeURIComponent(run.name))}>{run.name}</Link>
              ) : (
                'one-off YAML'
              ),
            },
            { label: 'Started', value: new Date(run.startedAt).toLocaleString() },
            { label: 'Commit', value: `${run.commit.slice(0, 7)} ${run.commitMessage}` },
          ]}
        />
      </Container>

      <Tabs
        tabs={[
          {
            id: 'steps',
            label: 'Steps',
            content: (
              <SpaceBetween size="l">
                <RunSteps
                  run={run}
                  isRunActive={active}
                  isContinuing={(stepIndex) => action === `continue ${stepIndex}`}
                  onContinue={(stepIndex) => act(`continue ${stepIndex}`, () => continueRollout(runId, stepIndex))}
                />
                <ExpandableSection headerText="What was reviewed">
                  <ChangeGroups
                    changes={run.changes}
                    steps={run.steps}
                  />
                </ExpandableSection>
              </SpaceBetween>
            ),
          },
          { id: 'yaml', label: 'YAML', content: <YamlView yaml={run.yaml} /> },
        ]}
      />
    </SpaceBetween>
  );
}

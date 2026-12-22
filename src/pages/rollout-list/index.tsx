import InfoHelpLink from '@/components/info/info-help-link';
import LoadError from '@/components/error/components/load-error';
import { useDocumentTitle } from '@/hooks/use-document-title';
import { useNotifications } from '@/hooks/use-notifications';
import { useQueryParams } from '@/hooks/use-query-params';
import { useGitPull } from '@/pages/git/api/git-pull';
import { Alert, Box, Button, Header, SpaceBetween, StatusIndicator, Tabs } from '@cloudscape-design/components';
import routing from '@routing';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useSWRConfig } from 'swr';
import { rolloutErrorMessage, statusVersion, useRolloutList } from './api/rollouts';
import RolloutTable from './components/rollout-table';
import RunHistoryTable from './components/run-history-table';
import UnfinishedAlert from './components/unfinished-alert';

const TAB_QUERY_PARAM = 'tab';
const HISTORY_TAB = 'one-off';

const HELP = (
  <div>
    <p>
      A rollout is a YAML file in <code>rollouts/</code> of the config repo. It updates several apps in a given order,
      restarts them and makes sure a new process stays up before it goes on.
    </p>
    <p>
      Opening a rollout checks its apps and shows what will change. Nothing is written to hosts until you press Run at
      the bottom of that page.
    </p>
    <p>
      Drift — an update would change files. Restart pending — files are written, but the process may be older than them.
      Stopped by a rollout — a rollout stopped a service and did not start it.
    </p>
    <p>A one-off rollout is a YAML that is pasted or comes with a link, usually from an AI agent. It is not in git.</p>
  </div>
);

export default function RolloutList() {
  useDocumentTitle('Rollouts');
  const navigate = useNavigate();
  const { getQueryParam, setQueryParam } = useQueryParams();
  const { data, error, isLoading, mutate } = useRolloutList();
  const { mutate: mutateKeys } = useSWRConfig();
  const { trigger: pull, isMutating: isPulling } = useGitPull();
  const notify = useNotifications((state) => state.add);
  const [activeTab, setActiveTab] = useState(getQueryParam(TAB_QUERY_PARAM) === HISTORY_TAB ? HISTORY_TAB : 'git');

  async function refresh() {
    await Promise.all([
      mutate(),
      mutateKeys(
        (key) => Array.isArray(key) && (key[0] === '/rollout/runs' || String(key[0]).startsWith('/rollout/status/')),
      ),
    ]);
  }

  async function pullAndRefresh() {
    try {
      await pull();
      await refresh();
    } catch (failure) {
      notify({
        id: 'rollout-pull',
        type: 'error',
        header: 'Pull failed',
        content: rolloutErrorMessage(failure),
        statusIconAriaLabel: 'error',
      });
    }
  }

  const head = data?.head;
  return (
    <SpaceBetween size="l">
      <Header
        variant="h1"
        info={
          <InfoHelpLink
            title="Rollouts"
            content={HELP}
          />
        }
        description={head ? `Commit ${head.commit.slice(0, 7)} ${head.shortMessage}` : undefined}
        actions={
          <SpaceBetween
            direction="horizontal"
            size="xs"
          >
            <Button
              iconName="refresh"
              ariaLabel="Refresh"
              onClick={refresh}
            />
            <Button
              onClick={pullAndRefresh}
              loading={isPulling}
            >
              Pull from Git
            </Button>
            <Button onClick={() => navigate(routing.rolloutOneOff)}>One-off rollout</Button>
          </SpaceBetween>
        }
      >
        Rollouts {isLoading && <StatusIndicator type="loading">Fetching</StatusIndicator>}
      </Header>

      {data?.active && (
        <Alert type="info">
          {data.active.status === 'PAUSED' ? 'Waiting at a pause: ' : 'Running now: '}
          <Link to={routing.rolloutRun.replace(':runId', data.active.runId)}>{data.active.title}</Link>
        </Alert>
      )}
      {data && data.unfinished.length > 0 && <UnfinishedAlert services={data.unfinished} />}
      {data && data.interrupted.length > 0 && (
        <Alert
          type="warning"
          header="A restart of the operator has interrupted a one-off rollout"
        >
          {data.interrupted.map((run) => (
            <div key={run.runId}>
              <Link to={routing.rolloutRun.replace(':runId', run.runId)}>{run.title}</Link>, not done:{' '}
              {run.unfinishedSteps.join(', ')}
            </div>
          ))}
        </Alert>
      )}
      {data && data.ignoredFiles.length > 0 && (
        <Alert type="warning">
          Not read, the name must be like <Box variant="code">deploy-api.yaml</Box>: {data.ignoredFiles.join(', ')}
        </Alert>
      )}
      {error && (
        <LoadError
          error={error}
          onRetry={refresh}
          resource="rollouts"
        >
          {rolloutErrorMessage(error)}
        </LoadError>
      )}

      <Tabs
        activeTabId={activeTab}
        onChange={({ detail }) => {
          setActiveTab(detail.activeTabId);
          setQueryParam(TAB_QUERY_PARAM, detail.activeTabId === HISTORY_TAB ? HISTORY_TAB : null);
        }}
        tabs={[
          {
            id: 'git',
            label: 'From git',
            content: (
              <RolloutTable
                rollouts={data?.rollouts ?? []}
                dir={data?.dir ?? 'rollouts'}
                version={data ? statusVersion(data) : ''}
                isLoading={isLoading}
              />
            ),
          },
          {
            id: HISTORY_TAB,
            label: 'One-off history',
            content: <RunHistoryTable empty="No one-off rollouts have been run yet" />,
          },
        ]}
      />
    </SpaceBetween>
  );
}

import { useDocumentTitle } from '@/hooks/use-document-title';
import { type RolloutSource, useRolloutList } from '@/pages/rollout-list/api/rollouts';
import RunHistoryTable from '@/pages/rollout-list/components/run-history-table';
import { Alert, Header, SpaceBetween, Tabs } from '@cloudscape-design/components';
import routing from '@routing';
import { useMemo } from 'react';
import { Link, useParams } from 'react-router';
import RolloutOverview from './components/rollout-overview';
import YamlView from './components/yaml-view';
import { usePreview } from './use-preview';

/** A rollout from git. Opening it checks the hosts and changes nothing. */
export default function RolloutView() {
  const { name = '' } = useParams();
  useDocumentTitle(`Rollout ${name}`);
  const source = useMemo<RolloutSource>(() => ({ name }), [name]);
  const { preview, receivedAt, error, isLoading, check } = usePreview(source);
  const active = useRolloutList().data?.active;

  return (
    <SpaceBetween size="l">
      <Header
        variant="h1"
        description={preview?.title}
      >
        {name}
      </Header>
      {active && (
        <Alert type="info">
          Another run has to finish first:{' '}
          <Link to={routing.rolloutRun.replace(':runId', active.runId)}>{active.title}</Link>
        </Alert>
      )}
      <Tabs
        tabs={[
          {
            id: 'overview',
            label: 'Overview',
            content: (
              <RolloutOverview
                preview={preview}
                receivedAt={receivedAt}
                isLoading={isLoading}
                error={error}
                onCheck={check}
              />
            ),
          },
          {
            id: 'yaml',
            label: 'YAML',
            disabled: !preview,
            content: preview && <YamlView yaml={preview.yaml} />,
          },
          {
            id: 'runs',
            label: 'Runs',
            content: (
              <RunHistoryTable
                name={name}
                empty="It has not been run yet"
              />
            ),
          },
        ]}
      />
    </SpaceBetween>
  );
}

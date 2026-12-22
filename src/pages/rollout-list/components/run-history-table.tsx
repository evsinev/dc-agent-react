import LoadError from '@/components/error/components/load-error';
import { type RunSummary, rolloutErrorMessage, useRolloutRuns } from '@/pages/rollout-list/api/rollouts';
import { useCollection } from '@cloudscape-design/collection-hooks';
import { Box, Pagination } from '@cloudscape-design/components';
import Table from '@cloudscape-design/components/table';
import routing from '@routing';
import { Link } from 'react-router';
import RunStatusIndicator from './run-status-indicator';

const PAGE_SIZE = 20;

type Props = {
  /** Absent — one-off runs. */
  name?: string;
  empty: string;
};

export default function RunHistoryTable({ name, empty }: Props) {
  const { data, error, isLoading, mutate } = useRolloutRuns(name);
  const { items, collectionProps, paginationProps } = useCollection<RunSummary>(data?.runs ?? [], {
    sorting: {},
    pagination: { pageSize: PAGE_SIZE },
  });

  const loadError = error && (
    <LoadError
      error={error}
      onRetry={() => mutate()}
      resource="runs"
    >
      {rolloutErrorMessage(error)}
    </LoadError>
  );

  return (
    <>
      {items.length > 0 && loadError}
      <Table<RunSummary>
        {...collectionProps}
        variant="borderless"
        wrapLines
        ariaLabels={{ tableLabel: 'Runs' }}
        trackBy="runId"
        items={items}
        loading={isLoading}
        loadingText="Loading runs"
        columnDefinitions={[
          {
            id: 'startedAt',
            header: 'Started',
            cell: (run) => (
              <Link to={routing.rolloutRun.replace(':runId', run.runId)}>
                {new Date(run.startedAt).toLocaleString()}
              </Link>
            ),
            sortingField: 'startedAt',
            isRowHeader: true,
          },
          ...(name
            ? []
            : [{ id: 'title', header: 'Title', cell: (run: RunSummary) => run.title, sortingField: 'title' }]),
          {
            id: 'status',
            header: 'Result',
            cell: (run) => <RunStatusIndicator status={run.status} />,
            sortingField: 'status',
          },
          { id: 'message', header: 'What was done', cell: (run) => run.message ?? run.summary },
          { id: 'apps', header: 'Apps', cell: (run) => run.apps.join(', ') },
          { id: 'commit', header: 'Commit', cell: (run) => run.commit.slice(0, 7) },
        ]}
        pagination={data && data.runs.length > PAGE_SIZE ? <Pagination {...paginationProps} /> : undefined}
        empty={loadError || <Box color="inherit">{empty}</Box>}
      />
    </>
  );
}

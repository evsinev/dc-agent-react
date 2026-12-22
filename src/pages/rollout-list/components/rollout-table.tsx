import type { RolloutListItem } from '@/pages/rollout-list/api/rollouts';
import { useCollection } from '@cloudscape-design/collection-hooks';
import { Box, SpaceBetween, TextFilter } from '@cloudscape-design/components';
import Table from '@cloudscape-design/components/table';
import routing from '@routing';
import { Link } from 'react-router';
import RolloutStatusIndicator from './rollout-status-indicator';
import RunStatusIndicator from './run-status-indicator';

type Props = {
  rollouts: RolloutListItem[];
  dir: string;
  /** Statuses are asked again when it changes. */
  version: string;
  isLoading: boolean;
};

export default function RolloutTable({ rollouts, dir, version, isLoading }: Props) {
  const { items, collectionProps, filterProps } = useCollection<RolloutListItem>(rollouts, {
    sorting: {},
    filtering: {
      noMatch: 'No rollouts match',
      filteringFunction: (item, text) =>
        [item.name, item.title ?? '', ...item.apps].join(' ').toLowerCase().includes(text.trim().toLowerCase()),
    },
  });

  return (
    <Table<RolloutListItem>
      {...collectionProps}
      variant="borderless"
      wrapLines
      ariaLabels={{ tableLabel: 'Rollouts from git' }}
      trackBy="name"
      items={items}
      loading={isLoading}
      loadingText="Loading rollouts"
      filter={
        rollouts.length > 0 ? (
          <TextFilter
            {...filterProps}
            filteringPlaceholder="Find by name, title or app"
            filteringAriaLabel="Find rollouts"
          />
        ) : undefined
      }
      columnDefinitions={[
        {
          id: 'name',
          header: 'Rollout',
          cell: (item) => <Link to={routing.rollout.replace(':name', encodeURIComponent(item.name))}>{item.name}</Link>,
          sortingField: 'name',
          isRowHeader: true,
        },
        {
          id: 'status',
          header: 'Status',
          cell: (item) => (
            <RolloutStatusIndicator
              name={item.name}
              version={version}
            />
          ),
        },
        { id: 'title', header: 'Title', cell: (item) => item.title ?? '', sortingField: 'title' },
        { id: 'apps', header: 'Apps', cell: (item) => item.apps.join(', ') },
        {
          id: 'lastRun',
          header: 'Last run',
          cell: ({ lastRun }) =>
            lastRun ? (
              <SpaceBetween
                direction="horizontal"
                size="xs"
              >
                <RunStatusIndicator status={lastRun.status} />
                <Link to={routing.rolloutRun.replace(':runId', lastRun.runId)}>
                  {new Date(lastRun.startedAt).toLocaleString()}
                </Link>
              </SpaceBetween>
            ) : (
              'never'
            ),
        },
      ]}
      empty={
        <Box color="inherit">
          No files in {dir}/ of the config repo. Add one there, or run a one-off rollout from a YAML.
        </Box>
      }
    />
  );
}

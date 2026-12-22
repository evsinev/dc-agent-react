import type { ChangeGroup, RolloutStep } from '@/pages/rollout-list/api/rollouts';
import { Alert, Badge, Box, ExpandableSection, SpaceBetween } from '@cloudscape-design/components';
import DiffLines from './diff-lines';

const OPERATIONS: Record<string, string> = {
  CREATE_DIRECTORY: 'Create directory',
  COPY_FILE: 'Write file',
  WRITE_FILE: 'Write file',
  WRITE_TEMPLATE: 'Write file',
  MAKE_EXECUTABLE: 'Make executable',
  CHANGE_ATTRIBUTES: 'Change attributes',
  DELETE: 'Delete',
};

const FILE_WRITES = new Set(['COPY_FILE', 'WRITE_FILE', 'WRITE_TEMPLATE']);

function headerOf(group: ChangeGroup): string {
  const attributes = group.attributes ? ` (${group.attributes})` : '';
  return `${OPERATIONS[group.type] ?? group.type} ${group.path}${attributes}`;
}

function appsOf(group: ChangeGroup): string {
  return group.apps.map((app) => `${app.appName} on ${app.host}`).join(', ');
}

/** @param total apps of the task in the rollout, with those that already match: "1 of 5" is not "all" */
function Group({ group, total }: { group: ChangeGroup; total: number }) {
  const isDifferent = group.apps.length < total;
  return (
    <ExpandableSection
      variant="footer"
      defaultExpanded
      headerText={
        <SpaceBetween
          direction="horizontal"
          size="xs"
        >
          <span>{headerOf(group)}</span>
          {group.runFile && <Badge color="blue">run</Badge>}
          <Badge color={isDifferent ? 'severity-medium' : 'grey'}>
            {group.apps.length === total ? `all ${total}` : `${group.apps.length} of ${total}`}
          </Badge>
        </SpaceBetween>
      }
    >
      <SpaceBetween size="xxs">
        <Box
          variant="small"
          color="text-body-secondary"
        >
          {appsOf(group)}
        </Box>
        {group.diff.length > 0 && <DiffLines lines={group.diff} />}
        {group.hiddenLines > 0 && (
          <Box color="text-status-warning">{group.hiddenLines} more lines, see the full check of the app</Box>
        )}
        {group.diff.length === 0 && FILE_WRITES.has(group.type) && (
          <Box color="text-body-secondary">The check does not show the content of this file.</Box>
        )}
      </SpaceBetween>
    </ExpandableSection>
  );
}

const MAX_DIFFERENCES = 5;

/** How many apps of the task the rollout updates, with those that already match. */
function updatesOf(steps: RolloutStep[], task: string): number {
  return steps.filter((step) => step.type === 'UPDATE' && step.taskName === task).length;
}

/** Apps of one task are expected to get the same changes; a host that differs is named before the first diff. */
export function HostDifferences({ changes, steps }: { changes: ChangeGroup[]; steps: RolloutStep[] }) {
  const different = changes.filter((group) => group.apps.length < updatesOf(steps, group.taskName));
  if (different.length === 0) {
    return null;
  }
  return (
    <Alert
      type="warning"
      header="Hosts of one task do not get the same changes"
    >
      {different.slice(0, MAX_DIFFERENCES).map((group, index) => (
        <div
          key={index}
          style={{ overflowWrap: 'anywhere' }}
        >
          {headerOf(group)}: only {appsOf(group)}
        </div>
      ))}
      {different.length > MAX_DIFFERENCES && <div>and {different.length - MAX_DIFFERENCES} more, see below</div>}
    </Alert>
  );
}

type Props = {
  changes: ChangeGroup[];
  steps: RolloutStep[];
  /** Some app could not be checked: no changes here does not mean that there are none. */
  isIncomplete?: boolean;
};

/**
 * Equal changes of different hosts are shown once, so a host that differs stands out. Grouped by
 * task: different apps have nothing in common.
 */
export default function ChangeGroups({ changes, steps, isIncomplete }: Props) {
  const incomplete = isIncomplete && (
    <Box color="text-status-warning">This is not the whole picture: the problems above have to be solved first.</Box>
  );
  if (changes.length === 0) {
    return incomplete || <Box color="text-body-secondary">No files change.</Box>;
  }
  const tasks = [...new Set(changes.map((change) => change.taskName))];
  return (
    <SpaceBetween size="m">
      {incomplete}
      {tasks.map((task) => (
        <div key={task}>
          {tasks.length > 1 && <Box variant="h3">{task}</Box>}
          {changes
            .filter((change) => change.taskName === task)
            .map((group, index) => (
              <Group
                key={index}
                group={group}
                total={updatesOf(steps, task)}
              />
            ))}
        </div>
      ))}
    </SpaceBetween>
  );
}

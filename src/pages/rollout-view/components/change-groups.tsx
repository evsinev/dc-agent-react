import type { ChangeGroup } from '@/pages/rollout-list/api/rollouts';
import { Badge, Box, ExpandableSection, SpaceBetween } from '@cloudscape-design/components';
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

function Group({ group }: { group: ChangeGroup }) {
  const everywhere = group.apps.length === group.taskApps;
  const apps = group.apps.map((app) => app.appName).join(', ');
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
          <Badge color={everywhere ? 'grey' : 'severity-medium'}>
            {everywhere ? `all ${group.taskApps}` : `${group.apps.length} of ${group.taskApps}`}
          </Badge>
        </SpaceBetween>
      }
    >
      <SpaceBetween size="xxs">
        <Box
          variant="small"
          color="text-body-secondary"
        >
          {apps}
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

/**
 * Equal changes of different hosts are shown once, so a host that differs stands out. Grouped by
 * task: different apps have nothing in common.
 */
export default function ChangeGroups({ changes }: { changes: ChangeGroup[] }) {
  if (changes.length === 0) {
    return <Box color="text-body-secondary">No files change.</Box>;
  }
  const tasks = [...new Set(changes.map((change) => change.taskName))];
  return (
    <SpaceBetween size="m">
      {tasks.map((task) => (
        <div key={task}>
          {tasks.length > 1 && <Box variant="h3">{task}</Box>}
          {changes
            .filter((change) => change.taskName === task)
            .map((group, index) => (
              <Group
                key={index}
                group={group}
              />
            ))}
        </div>
      ))}
    </SpaceBetween>
  );
}

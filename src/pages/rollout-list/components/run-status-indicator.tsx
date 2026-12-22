import type { RunStatus } from '@/pages/rollout-list/api/rollouts';
import { StatusIndicator, type StatusIndicatorProps } from '@cloudscape-design/components';

const STATUSES: Record<RunStatus, { type: StatusIndicatorProps.Type; text: string }> = {
  RUNNING: { type: 'in-progress', text: 'Running' },
  PAUSED: { type: 'pending', text: 'Paused' },
  DONE: { type: 'success', text: 'Done' },
  FAILED: { type: 'error', text: 'Failed' },
  STOPPED: { type: 'stopped', text: 'Stopped' },
  INTERRUPTED: { type: 'error', text: 'Interrupted' },
};

export default function RunStatusIndicator({ status }: { status: RunStatus }) {
  const { type, text } = STATUSES[status];
  return <StatusIndicator type={type}>{text}</StatusIndicator>;
}

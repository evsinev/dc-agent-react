import {
  type RolloutStatusResponse,
  type RolloutStatusType,
  rolloutErrorMessage,
  useRolloutStatus,
} from '@/pages/rollout-list/api/rollouts';
import { Box, Popover, StatusIndicator, type StatusIndicatorProps } from '@cloudscape-design/components';

const TYPES: Record<RolloutStatusType, StatusIndicatorProps.Type> = {
  INVALID: 'error',
  RUNNING: 'in-progress',
  STOPPED_BY_ROLLOUT: 'error',
  RESTART_PENDING: 'warning',
  ERROR: 'error',
  DRIFT: 'warning',
  OK: 'success',
};

function textOf({ status, driftApps, totalApps }: RolloutStatusResponse): string {
  switch (status) {
    case 'INVALID':
      return 'Invalid file';
    case 'RUNNING':
      return 'Running';
    case 'STOPPED_BY_ROLLOUT':
      return 'Stopped by a rollout';
    case 'RESTART_PENDING':
      return 'Restart pending';
    case 'ERROR':
      return 'Error';
    case 'DRIFT':
      return `Drift: ${driftApps} of ${totalApps}`;
    case 'OK':
      return 'OK';
  }
}

export default function RolloutStatusIndicator({ name, version }: { name: string; version: string }) {
  const { data, error, isLoading, isValidating } = useRolloutStatus(name, version);
  if (isLoading) {
    return <StatusIndicator type="loading">Checking</StatusIndicator>;
  }
  const type = data && !error ? TYPES[data.status] : 'error';
  const text = data && !error ? textOf(data) : 'Error';
  const details = error ? rolloutErrorMessage(error) : data?.message;
  const indicator = (
    <StatusIndicator
      type={type}
      colorOverride={isValidating ? 'grey' : undefined}
    >
      {text}
    </StatusIndicator>
  );
  if (!details) {
    return indicator;
  }
  return (
    <Popover
      dismissButton={false}
      size="large"
      content={
        <Box>
          <span style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{details}</span>
        </Box>
      }
    >
      {indicator}
    </Popover>
  );
}

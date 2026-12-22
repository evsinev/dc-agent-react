import { formatAge } from '@/components/age';
import type { RolloutRun, RolloutStep, StepStatus } from '@/pages/rollout-list/api/rollouts';
import { Box, Button, ExpandableSection, SpaceBetween } from '@cloudscape-design/components';
import Steps, { type StepsProps } from '@cloudscape-design/components/steps';

const STATUSES: Record<StepStatus, { status: StepsProps.Status; label: string }> = {
  PENDING: { status: 'not-started', label: 'Not started' },
  RUNNING: { status: 'loading', label: 'In progress' },
  PAUSED: { status: 'pending', label: 'Waiting for you' },
  DONE: { status: 'success', label: 'Done' },
  SKIPPED: { status: 'stopped', label: 'Skipped' },
  FAILED: { status: 'error', label: 'Failed' },
};

function headerOf(step: RolloutStep): string {
  if (step.type === 'PAUSE') {
    return 'Pause';
  }
  if (step.type === 'WAIT') {
    return `Wait ${step.waitSeconds}s`;
  }
  const verb = { UPDATE: 'Update', STOP: 'Stop', START: 'Start' }[step.type];
  return `${verb} ${step.appName} on ${step.host}`;
}

type DetailsProps = {
  step: RolloutStep;
  isRunActive: boolean;
  isContinuing: boolean;
  onContinue: () => void;
};

function Details({ step, isRunActive, isContinuing, onContinue }: DetailsProps) {
  const isFailed = step.status === 'FAILED';
  const took = step.finishedAt > 0 && step.startedAt > 0 ? step.finishedAt - step.startedAt : 0;
  return (
    <SpaceBetween size="xs">
      {step.type === 'PAUSE' && <span style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{step.text}</span>}
      {step.type !== 'PAUSE' && step.type !== 'WAIT' && (
        <Box color="text-body-secondary">
          {step.action}
          {step.verify ? `; ${step.verify}` : ''}
        </Box>
      )}
      {step.statusText && (
        <Box color={isFailed ? 'text-status-error' : 'inherit'}>
          <span style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{step.statusText}</span>
          {took >= 1000 && !isFailed ? ` · ${formatAge(took)}` : ''}
        </Box>
      )}
      {step.status === 'PAUSED' && isRunActive && (
        <Button
          variant="primary"
          loading={isContinuing}
          onClick={onContinue}
        >
          Continue
        </Button>
      )}
      {step.logLines && (
        <ExpandableSection
          headerText="Last lines of the log"
          defaultExpanded
        >
          <pre style={{ margin: 0, overflowX: 'auto', maxHeight: 400, fontSize: 12 }}>{step.logLines}</pre>
        </ExpandableSection>
      )}
    </SpaceBetween>
  );
}

type Props = {
  run: RolloutRun;
  isRunActive: boolean;
  isContinuing: (stepIndex: number) => boolean;
  onContinue: (stepIndex: number) => void;
};

export default function RunSteps({ run, isRunActive, isContinuing, onContinue }: Props) {
  return (
    <Steps
      ariaLabel="Steps of the run"
      steps={run.steps.map((step, index) => ({
        status: STATUSES[step.status].status,
        statusIconAriaLabel: STATUSES[step.status].label,
        header: headerOf(step),
        details: (
          <Details
            step={step}
            isRunActive={isRunActive}
            isContinuing={isContinuing(index)}
            onContinue={() => onContinue(index)}
          />
        ),
      }))}
    />
  );
}

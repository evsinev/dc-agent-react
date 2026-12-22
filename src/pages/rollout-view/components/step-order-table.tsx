import type { RolloutProblem, RolloutStep } from '@/pages/rollout-list/api/rollouts';
import { Badge, Box, SpaceBetween } from '@cloudscape-design/components';
import Table from '@cloudscape-design/components/table';
import routing from '@routing';
import { Link } from 'react-router';
import StepIcon from './step-icon';

type Props = {
  steps: RolloutStep[];
  problems: RolloutProblem[];
};

type Row = RolloutStep & { index: number };

function WhatHappens({ step }: { step: Row }) {
  if (step.effect === 'PAUSE') {
    return (
      <span>
        <b>Pause:</b> {step.text}
      </span>
    );
  }
  if (step.effect === 'SKIP') {
    return <Box color="text-status-inactive">{step.note ?? 'nothing to do'}</Box>;
  }
  return (
    <SpaceBetween
      direction="horizontal"
      size="xs"
    >
      <span>{step.action}</span>
      {step.runChanges && <Badge color="blue">run changes</Badge>}
      {step.overridden && <Badge>own settings</Badge>}
      {step.note && <Box color="text-body-secondary">{step.note}</Box>}
    </SpaceBetween>
  );
}

/** Every step in the order it will be executed. */
export default function StepOrderTable({ steps, problems }: Props) {
  const linesWithProblems = new Set(problems.map((problem) => problem.line));
  const rows: Row[] = steps.map((step, index) => ({ ...step, index: index + 1 }));

  return (
    <Table<Row>
      variant="borderless"
      contentDensity="compact"
      wrapLines
      ariaLabels={{ tableLabel: 'Order' }}
      trackBy="index"
      items={rows}
      columnDefinitions={[
        { id: 'index', header: '#', cell: (step) => step.index, width: 50 },
        {
          id: 'icon',
          header: <span aria-label="Action" />,
          cell: (step) => (
            <StepIcon
              step={step}
              hasProblem={linesWithProblems.has(step.line)}
            />
          ),
          width: 50,
        },
        {
          id: 'app',
          header: 'App',
          isRowHeader: true,
          cell: (step) =>
            step.appName ? (
              <Link to={routing.app.replace(':appName', encodeURIComponent(step.appName))}>{step.appName}</Link>
            ) : (
              ''
            ),
          minWidth: 160,
        },
        { id: 'host', header: 'Host', cell: (step) => step.host ?? '', minWidth: 120 },
        { id: 'service', header: 'Service', cell: (step) => step.serviceName ?? '', minWidth: 120 },
        { id: 'action', header: 'What happens', cell: (step) => <WhatHappens step={step} />, minWidth: 260 },
        { id: 'verify', header: 'Done when', cell: (step) => step.verify ?? '', minWidth: 200 },
      ]}
    />
  );
}

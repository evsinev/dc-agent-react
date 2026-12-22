import type { RolloutStep, StepEffect } from '@/pages/rollout-list/api/rollouts';
import Icon, { IconProps } from '@cloudscape-design/components/icon';

type StepIconProps = { name: IconProps.Name; variant: IconProps.Variant; label: string };

const ICONS: Record<StepEffect, StepIconProps> = {
  UPDATE: { name: 'upload', variant: 'link', label: 'Update' },
  WRITE_FILES: { name: 'upload', variant: 'link', label: 'Write files' },
  ACTIVATE: { name: 'refresh', variant: 'link', label: 'Restart' },
  STOP: { name: 'stop-circle', variant: 'error', label: 'Stop' },
  START: { name: 'play', variant: 'success', label: 'Start' },
  PAUSE: { name: 'pause', variant: 'warning', label: 'Pause' },
  WAIT: { name: 'status-pending', variant: 'subtle', label: 'Wait' },
  SKIP: { name: 'subtract-minus', variant: 'disabled', label: 'Nothing to do' },
};

/** What a step does at a glance; the row says the same in words. */
export default function StepIcon({ step, hasProblem }: { step: RolloutStep; hasProblem?: boolean }) {
  const icon: StepIconProps = hasProblem
    ? { name: 'status-warning', variant: 'error', label: 'Problem' }
    : ICONS[step.effect];
  return (
    <Icon
      name={icon.name}
      variant={icon.variant}
      ariaLabel={icon.label}
    />
  );
}

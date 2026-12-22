import type { RolloutPreview } from '@/pages/rollout-list/api/rollouts';
import { beforeEach, describe, expect, rstest, test } from '@rstest/core';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { mockRollout } from '../../../../mock/mock-rollouts';
import RolloutOverview from './rollout-overview';

rstest.mock('@/libs/logger', () => ({ default: () => {} }));

const noop = () => {};

function previewOf(name: string): RolloutPreview {
  return mockRollout('/rollout/preview', { name })?.body as RolloutPreview;
}

function show(preview: RolloutPreview) {
  return render(
    <MemoryRouter>
      <RolloutOverview
        preview={preview}
        isLoading={false}
        onCheck={noop}
      />
    </MemoryRouter>,
  );
}

function runButton() {
  return screen.getByRole('button', { name: /^(Run: |Nothing to run)/ }) as HTMLButtonElement;
}

describe('RolloutOverview', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  test('says on the button what will happen, after everything there is to read', () => {
    show(previewOf('deploy-agents'));

    expect(runButton().textContent).toBe('Run: update 2 apps');
    const order = screen.getByRole('heading', { name: 'Order' });
    expect(order.compareDocumentPosition(runButton()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByText('all 2')).toBeTruthy();
    expect(screen.getByText('1 of 2')).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Pause' })).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Nothing to do' })).toBeTruthy();
  });

  test('problems are shown with lines, and there is no way to run', () => {
    show(previewOf('billing'));

    expect(screen.getByText(/line 4: No app 'biling-api'/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Copy for the agent' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Run/ })).toBeNull();
  });

  test('a plan with problems cannot be started', () => {
    const preview = previewOf('deploy-agents');
    show({
      ...preview,
      ready: false,
      previewId: undefined,
      problems: [{ line: 6, message: 'sandbox-1 does not answer' }],
    });

    const button = runButton();
    fireEvent.click(button);
    expect(button.getAttribute('aria-disabled') === 'true' || button.disabled).toBe(true);
    expect(screen.getByRole('img', { name: 'Problem' })).toBeTruthy();
  });

  test('texts of the YAML are text', () => {
    const preview = previewOf('deploy-agents');
    const steps = preview.steps.map((step) =>
      step.type === 'PAUSE' ? { ...step, text: '<img src=x onerror=alert(1)>[link](javascript:1)' } : step,
    );
    const { container } = show({ ...preview, steps });

    expect(screen.getByText(/<img src=x onerror/)).toBeTruthy();
    expect(container.querySelector('img[src="x"]')).toBeNull();
  });
});

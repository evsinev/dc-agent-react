import type { RolloutPreview } from '@/pages/rollout-list/api/rollouts';
import { beforeEach, describe, expect, rstest, test } from '@rstest/core';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { mockRollout } from '../../../../mock/mock-rollouts';
import RolloutOverview from './rollout-overview';

rstest.mock('@/libs/logger', () => ({ default: () => {} }));

const noopAsync = async () => {};

function previewOf(name: string): RolloutPreview {
  return mockRollout('/rollout/preview', { name })?.body as RolloutPreview;
}

function show(preview: RolloutPreview) {
  return render(
    <MemoryRouter>
      <RolloutOverview state={{ preview, isLoading: false, check: noopAsync, run: noopAsync }} />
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
    // deploy-agent-3 has nothing to change, and one of the other two differs
    expect(screen.getByText('2 of 3')).toBeTruthy();
    expect(screen.getByText('1 of 3')).toBeTruthy();
    expect(screen.getByText('Hosts of one task do not get the same changes')).toBeTruthy();
    expect(screen.getByText(/only deploy-agent-2 on sandbox-2/)).toBeTruthy();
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

  test('an unfinished check is not "no changes"', () => {
    show({ ...previewOf('deploy-agents'), ready: false, changes: [], problems: [{ line: 6, message: 'no answer' }] });

    expect(screen.queryByText('No files change.')).toBeNull();
    expect(screen.getByText(/not the whole picture/)).toBeTruthy();
  });

  test('one host of five that differs is named before the diffs', () => {
    const preview = previewOf('deploy-agents');
    const only = { ...preview.changes[0], apps: preview.changes[0].apps.slice(0, 1), taskApps: 1 };
    show({ ...preview, changes: [only] });

    expect(screen.getByText('1 of 3')).toBeTruthy();
    const warning = screen.getByText(/only deploy-agent-1 on sandbox-1/);
    const diffs = screen.getByRole('heading', { name: 'What changes' });
    expect(warning.compareDocumentPosition(diffs) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  test('files written for a stopped service do not promise a signal', () => {
    const preview = previewOf('deploy-agents');
    show({ ...preview, steps: preview.steps.map((step) => ({ ...step, effect: 'WRITE_FILES' as const })) });

    expect(screen.queryByText('Updates')).toBeNull();
  });

  test('the age is of the check, not of the tab', () => {
    render(
      <MemoryRouter>
        <RolloutOverview
          state={{
            preview: previewOf('deploy-agents'),
            receivedAt: Date.now() - 20 * 60_000,
            isLoading: false,
            check: noopAsync,
            run: noopAsync,
          }}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText(/20 min ago/)).toBeTruthy();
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

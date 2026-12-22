import { beforeEach, expect, rstest, test } from '@rstest/core';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { SWRConfig } from 'swr';
import { __resetRollouts, mockRollout } from '../../../mock/mock-rollouts';
import RolloutRunPage from './index';

rstest.mock('@/libs/logger', () => ({ default: () => {} }));

let answer: unknown;
rstest.mock('@/libs/client-post', () => ({ clientPost: async () => answer }));

function show() {
  render(
    <SWRConfig value={{ provider: () => new Map() }}>
      <MemoryRouter initialEntries={['/r/1']}>
        <Routes>
          <Route
            path="/r/:runId"
            element={<RolloutRunPage />}
          />
        </Routes>
      </MemoryRouter>
    </SWRConfig>,
  );
}

const past = () =>
  mockRollout('/rollout/run/view', { runId: '20261221-101500-0a1b2c3d' })?.body as { run: { steps: object[] } };

beforeEach(() => {
  cleanup();
  __resetRollouts();
});

test('whatever is accepted as a run can be shown', async () => {
  answer = past();
  show();
  expect(await screen.findByText('Failed, the rest was not started')).toBeTruthy();
});

test.each([
  ['a page of a proxy', () => '<html>Sign in</html>'],
  ['a run without its fields', () => ({ run: { status: 'DONE', steps: [] }, unfinished: [] })],
  [
    'an unknown state of a step',
    () => ({ ...past(), run: { ...past().run, steps: [{ ...past().run.steps[0], status: 'ODD' }] } }),
  ],
])('%s is an error on the page, not a broken page', async (_, make) => {
  answer = make();
  show();
  expect(await screen.findByText('Failed to load the run')).toBeTruthy();
});

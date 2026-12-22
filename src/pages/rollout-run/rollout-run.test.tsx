import { beforeEach, expect, rstest, test } from '@rstest/core';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { SWRConfig } from 'swr';
import { __resetRollouts, mockRollout } from '../../../mock/mock-rollouts';
import RolloutRunPage from './index';

rstest.mock('@/libs/logger', () => ({ default: () => {} }));

let answer: unknown;
/** Answers of commands, by url; everything else gets `answer`. */
let commands: Record<string, Promise<unknown>> = {};
rstest.mock('@/libs/client-post', () => ({ clientPost: async ({ url }: { url: string }) => commands[url] ?? answer }));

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
  commands = {};
});

test('whatever is accepted as a run can be shown', async () => {
  answer = past();
  show();
  expect(await screen.findByText('Failed, the rest was not started')).toBeTruthy();
});

test('a lost answer to Continue does not touch Preview the rest', async () => {
  const failed = past();
  answer = {
    ...failed,
    unfinished: [],
    run: { ...failed.run, status: 'PAUSED', steps: [{ ...failed.run.steps[0], type: 'PAUSE', status: 'PAUSED' }] },
  };
  let lose = (_: Error) => {};
  commands['/rollout/run/continue'] = new Promise((_, reject) => {
    lose = reject;
  });
  commands['/rollout/run/resume'] = new Promise(() => {});
  show();
  fireEvent.click(await screen.findByRole('button', { name: 'Continue' }));

  answer = failed;
  fireEvent.click(await screen.findByRole('button', { name: /Preview the rest/ }, { timeout: 5_000 }));
  await act(async () => lose(new Error('the answer is lost')));

  expect(screen.queryByText(/the answer is lost/)).toBeNull();
  expect(screen.getByRole('button', { name: /Preview the rest/ }).getAttribute('aria-disabled')).toBe('true');
}, 10_000);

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

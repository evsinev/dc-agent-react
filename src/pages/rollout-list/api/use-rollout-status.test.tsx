import { beforeEach, expect, rstest, test } from '@rstest/core';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { SWRConfig, useSWRConfig } from 'swr';
import { isStatusOrHistory, useRolloutRun, useRolloutStatus } from './rollouts';

rstest.mock('@/libs/logger', () => ({ default: () => {} }));

let answers: unknown[] = [];
let asked = 0;
const cache = new Map();
const realTimeout = globalThis.setTimeout;

rstest.mock('@/libs/client-post', () => ({
  clientPost: async () => {
    asked += 1;
    return answers.length > 1 ? answers.shift() : answers[0];
  },
}));

function wrapper({ children }: { children: ReactNode }) {
  return <SWRConfig value={{ provider: () => cache, shouldRetryOnError: false }}>{children}</SWRConfig>;
}

beforeEach(() => {
  asked = 0;
  cache.clear();
});

test('a new version asks for the status again and leaves nothing behind', async () => {
  answers = [{ status: 'OK' }, { status: 'STOPPED_BY_ROLLOUT' }];
  const { result, rerender } = renderHook(({ version }) => useRolloutStatus('api', version), {
    initialProps: { version: 'a' },
    wrapper,
  });
  await waitFor(() => expect(result.current.data?.status).toBe('OK'));
  const size = cache.size;

  for (const version of ['b', 'c', 'd']) {
    await act(async () => rerender({ version }));
  }

  await waitFor(() => expect(result.current.data?.status).toBe('STOPPED_BY_ROLLOUT'));
  expect(asked).toBe(4);
  expect(cache.size).toBe(size);
});

test('Refresh asks for the status again with the same version', async () => {
  answers = [{ status: 'OK' }, { status: 'ERROR' }];
  const { result } = renderHook(() => ({ swr: useRolloutStatus('api', 'a'), all: useSWRConfig() }), { wrapper });
  await waitFor(() => expect(result.current.swr.data?.status).toBe('OK'));

  await act(async () => {
    await result.current.all.mutate(isStatusOrHistory);
  });

  await waitFor(() => expect(result.current.swr.data?.status).toBe('ERROR'));
});

test('an answer that is not a run is an error, and following goes on', async () => {
  const run = { status: 'DONE', title: 't', yaml: '', commit: 'aaa', steps: [], changes: [] };
  const retries: (() => void)[] = [];
  const later = rstest.spyOn(globalThis, 'setTimeout').mockImplementation(((call: () => void, delay?: number) => {
    // the pause before the next request; everything else goes on
    return delay === 5000 ? retries.push(call) : realTimeout(call, delay);
  }) as typeof setTimeout);
  try {
    answers = ['<html>Sign in</html>', { run: null }, { run: { ...run, status: 'ODD' } }, { run, unfinished: [] }];
    const { result } = renderHook(
      () => {
        // SWR renders again only for what is read
        const { data, error } = useRolloutRun('1');
        return { data, error };
      },
      { wrapper },
    );
    for (let failed = 1; failed <= 3; failed += 1) {
      await waitFor(() => expect(retries).toHaveLength(failed));
      expect(result.current.error).toBeInstanceOf(Error);
      expect(result.current.data).toBeUndefined();
      await act(async () => retries[failed - 1]());
    }

    await waitFor(() => expect(result.current.data?.run.status).toBe('DONE'));
    expect(result.current.error).toBeUndefined();
  } finally {
    later.mockRestore();
  }
});

import { beforeEach, expect, rstest, test } from '@rstest/core';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { SWRConfig } from 'swr';
import { useRolloutRun, useRolloutStatus } from './rollouts';

rstest.mock('@/libs/logger', () => ({ default: () => {} }));

let answers: unknown[] = [];
let asked = 0;
const cache = new Map();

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

test('a page of a proxy is an error, not a run without fields', async () => {
  answers = ['<html>Sign in</html>'];
  const { result, unmount } = renderHook(() => useRolloutRun('1'), { wrapper });

  await waitFor(() => expect(result.current.error).toBeInstanceOf(Error));
  expect(result.current.data).toBeUndefined();
  unmount();
});

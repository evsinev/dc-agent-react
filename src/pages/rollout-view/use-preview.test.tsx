import type { RolloutPreview } from '@/pages/rollout-list/api/rollouts';
import { beforeEach, expect, rstest, test } from '@rstest/core';
import { act, renderHook } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { usePreview } from './use-preview';

type Pending = { yaml: string; resolve: (preview: RolloutPreview) => void };

const calls: Pending[] = [];

rstest.mock('@/pages/rollout-list/api/rollouts', () => ({
  previewRollout: ({ yaml }: { yaml: string }) =>
    new Promise<RolloutPreview>((resolve) => {
      calls.push({ yaml, resolve });
    }),
  startRollout: () => Promise.reject(new Error('lost')),
}));

function answer(call: Pending, previewId: string) {
  return act(async () => call.resolve({ previewId } as RolloutPreview));
}

beforeEach(() => {
  calls.length = 0;
});

test('a late answer about the previous YAML does not replace the current one', async () => {
  const { result, rerender } = renderHook(({ yaml }) => usePreview({ yaml }), {
    initialProps: { yaml: 'a' },
    wrapper: MemoryRouter,
  });
  rerender({ yaml: 'b' });
  expect(calls.map((call) => call.yaml)).toEqual(['a', 'b']);

  await answer(calls[1], 'of-b');
  await answer(calls[0], 'of-a');

  expect(result.current.preview?.previewId).toBe('of-b');
});

test('the old plan is gone while a new check is on its way', async () => {
  const { result } = renderHook(() => usePreview({ yaml: 'a' }), { wrapper: MemoryRouter });
  await answer(calls[0], 'first');
  expect(result.current.preview?.previewId).toBe('first');

  act(() => {
    result.current.check();
  });

  expect(result.current.isLoading).toBe(true);
  expect(result.current.preview).toBeUndefined();
  await answer(calls[1], 'second');
  expect(result.current.preview?.previewId).toBe('second');
});

test('a failed start stays until the next check', async () => {
  const { result } = renderHook(() => usePreview({ yaml: 'a' }), { wrapper: MemoryRouter });
  await answer(calls[0], 'first');

  await act(() => result.current.run());
  expect(result.current.startError).toBeInstanceOf(Error);
  expect(result.current.preview?.previewId).toBe('first');

  act(() => {
    result.current.check();
  });
  expect(result.current.startError).toBeUndefined();
});

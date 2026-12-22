import { expect, rstest, test } from '@rstest/core';
import { RequestError } from '@/components/error/models/error-model';
import { type RolloutListResponse, isRefusal, statusVersion } from './rollouts';

rstest.mock('@/libs/logger', () => ({ default: () => {} }));

const LIST = {
  head: { commit: 'aaa' },
  rollouts: [{ name: 'api', apps: [], lastRun: { runId: '1', status: 'RUNNING' } }],
  unfinished: [],
  marksVersion: 'a',
} as unknown as RolloutListResponse;

test('statuses are asked again after a pull, a run or a service left behind by somebody else', () => {
  const versions = [
    LIST,
    { ...LIST, head: { ...LIST.head, commit: 'bbb' } },
    { ...LIST, rollouts: [{ ...LIST.rollouts[0], lastRun: { runId: '1', status: 'DONE' } }] },
    { ...LIST, active: { runId: '2', status: 'RUNNING' } },
    { ...LIST, marksVersion: 'b' },
  ].map((list) => statusVersion(list as RolloutListResponse));

  expect(new Set(versions).size).toBe(versions.length);
  expect(statusVersion(structuredClone(LIST))).toBe(versions[0]);
});

test('only an answer of the operator says that nothing was done', () => {
  const withStatus = (status?: number) => isRefusal(new RequestError({ title: 'x', status }));

  expect([400, 404, 409, 429].map(withStatus)).toEqual([true, true, true, true]);
  expect([undefined, 408, 500, 502, 504].map(withStatus)).toEqual([false, false, false, false, false]);
});

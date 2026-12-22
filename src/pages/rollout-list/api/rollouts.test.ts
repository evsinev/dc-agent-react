import { expect, rstest, test } from '@rstest/core';
import { type RolloutListResponse, statusVersion } from './rollouts';

rstest.mock('@/libs/logger', () => ({ default: () => {} }));

const LIST = {
  head: { commit: 'aaa' },
  rollouts: [{ name: 'api', apps: [], lastRun: { runId: '1', status: 'RUNNING' } }],
  unfinished: [],
} as unknown as RolloutListResponse;

test('statuses are asked again after a pull, a run or a service left behind by somebody else', () => {
  const versions = [
    LIST,
    { ...LIST, head: { ...LIST.head, commit: 'bbb' } },
    { ...LIST, rollouts: [{ ...LIST.rollouts[0], lastRun: { runId: '1', status: 'DONE' } }] },
    { ...LIST, active: { runId: '2', status: 'RUNNING' } },
    { ...LIST, unfinished: [{ runId: '2', appName: 'api-1' }] },
  ].map((list) => statusVersion(list as RolloutListResponse));

  expect(new Set(versions).size).toBe(versions.length);
  expect(statusVersion(structuredClone(LIST))).toBe(versions[0]);
});

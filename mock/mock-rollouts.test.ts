import { beforeEach, describe, expect, test } from '@rstest/core';
import type { RolloutPreview } from '../src/pages/rollout-list/api/rollouts';
import { __resetRollouts, mockRollout } from './mock-rollouts';

const HEAD = 'title: t\ndefaults: { activate: HANGUP, verify: { stable: 5s } }\n';

function previewOf(yaml: string): RolloutPreview {
  return mockRollout('/rollout/preview', { yaml })?.body as RolloutPreview;
}

describe('the mock previews the YAML it gets', () => {
  beforeEach(() => __resetRollouts());

  test('whatever the order of the keys of a step is', () => {
    const { ready, steps } = previewOf(
      `${HEAD}steps:\n  - { activate: TERMINATE, update: deploy-agent-2 }\n  - { verify: { stable: 40s }, start: deploy-agent-2 }\n`,
    );

    expect(ready).toBe(true);
    expect(steps.map((step) => [step.type, step.appName, step.line])).toEqual([
      ['UPDATE', 'deploy-agent-2', 4],
      ['START', 'deploy-agent-2', 5],
    ]);
    expect(steps[0].action).toContain('svc -t');
    expect(steps[1].verify).toContain('runs 40s');
  });

  test.each([
    ['steps:\n  - null\n', 4],
    ['steps:\n  - update: { deploy-agent-2\n', 4],
    ['steps:\n  - activate: HANGUP\n', 4],
    ['steps: 1\n', 1],
  ])('and refuses what is not a rollout: %j', (steps, line) => {
    const { ready, problems, previewId } = previewOf(HEAD + steps);

    expect(ready).toBe(false);
    expect(previewId).toBeUndefined();
    expect(problems[0].line).toBeGreaterThanOrEqual(line);
  });

  test('nothing to preview is an error', () => {
    expect(mockRollout('/rollout/preview', {})?.status).toBe(400);
  });
});

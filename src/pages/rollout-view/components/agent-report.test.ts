import type { RolloutPreview } from '@/pages/rollout-list/api/rollouts';
import { expect, test } from '@rstest/core';
import { agentReport } from './agent-report';

test('the report has everything needed to fix the YAML', () => {
  const preview = {
    title: 'billing',
    yaml: 'title: billing\nsteps:\n  - update: biling\n',
    head: { commit: '3f2a91c07d5e4b8a', shortMessage: 'x', author: 'a', time: 0 },
    problems: [
      { line: 3, message: "No app 'biling' in apps/; similar: billing" },
      { line: 0, message: 'The agent does not answer' },
    ],
    warnings: [],
  } as unknown as RolloutPreview;

  expect(agentReport(preview)).toBe(`The rollout "billing" (one-off YAML) cannot run on commit 3f2a91c07d.

Problems:
- line 3: No app 'biling' in apps/; similar: billing
- The agent does not answer

YAML:
\`\`\`yaml
title: billing
steps:
  - update: biling
\`\`\`
`);
});

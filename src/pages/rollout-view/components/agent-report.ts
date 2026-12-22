import type { RolloutPreview, RolloutProblem } from '@/pages/rollout-list/api/rollouts';

export function problemText(problem: RolloutProblem): string {
  return problem.line > 0 ? `line ${problem.line}: ${problem.message}` : problem.message;
}

/** Everything the AI agent that wrote the YAML needs to fix it, as one text to paste into its chat. */
export function agentReport(preview: RolloutPreview): string {
  const source = preview.name ? `rollouts/${preview.name}.yaml` : 'one-off YAML';
  return [
    `The rollout "${preview.title ?? source}" (${source}) cannot run on commit ${preview.head.commit.slice(0, 10)}.`,
    '',
    'Problems:',
    ...preview.problems.map((problem) => `- ${problemText(problem)}`),
    ...(preview.warnings.length > 0
      ? ['', 'Warnings:', ...preview.warnings.map((warning) => `- ${problemText(warning)}`)]
      : []),
    '',
    'YAML:',
    '```yaml',
    preview.yaml.trimEnd(),
    '```',
    '',
  ].join('\n');
}

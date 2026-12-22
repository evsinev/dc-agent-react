import type {
  ChangeGroup,
  RolloutPreview,
  RolloutRun,
  RolloutStatusResponse,
  RolloutStep,
  RunSummary,
} from '../src/pages/rollout-list/api/rollouts';

/** Rollouts of the dev mock: previews are canned, a run advances with every poll. */

type Result = { body: unknown; status: number };

const HEAD = {
  commit: '3f2a91c07d5e4b8a9c1d2e3f4a5b6c7d8e9f0a1b',
  shortMessage: 'billing 2.1',
  author: 'Ada Example',
  time: 0,
};

const DEPLOY_YAML = `title: deploy-agent 1.4.2
defaults:
  activate: HANGUP
  verify: { timeout: 2m, stable: 5s }
steps:
  - update: deploy-agent-1
  - pause: "Look at the deploys"
  - update: deploy-agent-2
  - wait: 5s
  - update: deploy-agent-3
`;

const BROKEN_YAML = `title: billing 2.1
defaults: { activate: HANGUP, verify: { stable: 5s } }
steps:
  - update: biling-api
`;

function ok(body: unknown): Result {
  return { body, status: 200 };
}

function refused(status: number, errorMessage: string): Result {
  return { body: { errorCorrelationId: 'mock', errorMessage, httpReasonCode: status }, status };
}

function appStep(line: number, app: string, extra: Partial<RolloutStep> = {}): RolloutStep {
  return {
    line,
    type: 'UPDATE',
    effect: 'UPDATE',
    appName: app,
    taskName: 'deploy-agent',
    host: app.replace('deploy-agent', 'sandbox'),
    serviceName: 'deploy-agent',
    action: 'write files, svc -h',
    verify: 'a new process runs 5s, within 2m',
    activate: 'HANGUP',
    overridden: false,
    runChanges: true,
    changes: 2,
    waitSeconds: 0,
    status: 'PENDING',
    startedAt: 0,
    finishedAt: 0,
    ...extra,
  };
}

function otherStep(line: number, type: 'PAUSE' | 'WAIT', extra: Partial<RolloutStep>): RolloutStep {
  return {
    line,
    type,
    effect: type,
    action: type.toLowerCase(),
    overridden: false,
    runChanges: false,
    changes: 0,
    waitSeconds: 0,
    status: 'PENDING',
    startedAt: 0,
    finishedAt: 0,
    ...extra,
  };
}

function deploySteps(): RolloutStep[] {
  return [
    appStep(6, 'deploy-agent-1'),
    otherStep(7, 'PAUSE', { text: 'Look at the deploys' }),
    appStep(8, 'deploy-agent-2'),
    otherStep(9, 'WAIT', { waitSeconds: 5, action: 'wait 5s' }),
    appStep(10, 'deploy-agent-3', {
      effect: 'SKIP',
      action: 'nothing: no changes',
      note: 'no changes',
      verify: undefined,
      runChanges: false,
      changes: 0,
    }),
  ];
}

const CHANGES: ChangeGroup[] = [
  {
    taskName: 'deploy-agent',
    type: 'WRITE_FILE',
    path: '/service/deploy-agent/run',
    attributes: '',
    diff: ['@@ -3,1 +3,1 @@', '-  example/deploy-agent:1.4.1', '+  example/deploy-agent:1.4.2'],
    hiddenLines: 0,
    runFile: true,
    apps: [
      { appName: 'deploy-agent-1', host: 'sandbox-1' },
      { appName: 'deploy-agent-2', host: 'sandbox-2' },
    ],
    taskApps: 2,
  },
  {
    taskName: 'deploy-agent',
    type: 'COPY_FILE',
    path: '/opt/deploy-agent/conf/app.yaml',
    attributes: '',
    diff: ['@@ -1,1 +1,1 @@', '-workers: 2', '+workers: 4'],
    hiddenLines: 0,
    runFile: false,
    apps: [{ appName: 'deploy-agent-2', host: 'sandbox-2' }],
    taskApps: 2,
  },
];

const PAST_RUN: RolloutRun = {
  runId: '20261221-101500-0a1b2c3d',
  title: 'Restart of billing',
  yaml: 'title: Restart of billing\nsteps:\n  - stop: deploy-agent-1\n  - start: deploy-agent-1\n',
  commit: HEAD.commit,
  commitMessage: HEAD.shortMessage,
  summary: 'restart 1 app',
  status: 'FAILED',
  message: 'deploy-agent-1: start not completed',
  startedAt: 1_797_848_100_000,
  finishedAt: 1_797_848_230_000,
  changes: [],
  steps: [
    appStep(3, 'deploy-agent-1', {
      type: 'STOP',
      effect: 'STOP',
      action: 'svc -d',
      verify: 'no process, within 2m',
      status: 'DONE',
      statusText: 'stopped',
      runChanges: false,
    }),
    appStep(4, 'deploy-agent-1', {
      type: 'START',
      effect: 'START',
      action: 'svc -u',
      status: 'FAILED',
      statusText: 'The service has started 40 times in 2m and does not stay up',
      logLines: 'cannot open /opt/deploy-agent/conf/app.yaml',
      runChanges: false,
    }),
  ],
};

let runs: RolloutRun[] = [PAST_RUN];
let previews = 0;
let runnable = new Map<string, RolloutPreview>();

/** For test isolation. */
export function __resetRollouts(): void {
  runs = [PAST_RUN];
  previews = 0;
  runnable = new Map();
}

function summaryOf(run: RolloutRun): RunSummary {
  const { steps, yaml: _yaml, changes: _changes, commitMessage: _message, ...rest } = run;
  return { ...rest, apps: [...new Set(steps.map((step) => step.appName).filter((app) => app !== undefined))] };
}

function isActive(run: RolloutRun): boolean {
  return run.status === 'RUNNING' || run.status === 'PAUSED';
}

function list(): Result {
  const byName = (name: string) => runs.map(summaryOf).find((run) => run.name === name);
  return ok({
    dir: 'rollouts',
    head: HEAD,
    rollouts: [
      { name: 'billing', title: 'billing 2.1', apps: ['biling-api'], lastRun: byName('billing') },
      {
        name: 'deploy-agents',
        title: 'deploy-agent 1.4.2',
        apps: ['deploy-agent-1', 'deploy-agent-2', 'deploy-agent-3'],
        lastRun: byName('deploy-agents'),
      },
    ],
    ignoredFiles: [],
    active: runs.map(summaryOf).find((run) => run.status === 'RUNNING' || run.status === 'PAUSED'),
    unfinished: [
      {
        runId: PAST_RUN.runId,
        runTitle: PAST_RUN.title,
        appName: 'deploy-agent-1',
        host: 'sandbox-1',
        serviceName: 'deploy-agent',
        stopped: true,
      },
    ],
  });
}

function status(name: string): Result {
  const response: RolloutStatusResponse =
    name === 'billing'
      ? { status: 'INVALID', message: "line 4: No app 'biling-api' in apps/", driftApps: 0, totalApps: 0 }
      : { status: 'DRIFT', driftApps: 2, totalApps: 3 };
  return ok(response);
}

function preview(name?: string, oneOff?: string): Result {
  if (name && name !== 'billing' && name !== 'deploy-agents') {
    return refused(404, `No rollout '${name}' in the repository`);
  }
  const yaml = oneOff ?? (name === 'billing' ? BROKEN_YAML : DEPLOY_YAML);
  const title = /^title: *(.*)$/m.exec(yaml)?.[1];
  const base = {
    name,
    title,
    yaml,
    head: HEAD,
    checkedAt: Date.now(),
    needsPull: false,
    uncommitted: [],
    warnings: [],
  };
  if (!title || yaml.includes('biling-api')) {
    const problems = title
      ? [{ line: 4, message: "No app 'biling-api' in apps/; similar: billing-api" }]
      : [{ line: 1, message: "No 'title': add one line that says what is updated and why" }];
    return ok({ ...base, ready: false, summary: '', problems, steps: [], changes: [], checks: [] });
  }
  previews += 1;
  const result: RolloutPreview = {
    ...base,
    previewId: `preview-${previews}`,
    ready: true,
    summary: 'update 2 apps',
    problems: [],
    warnings: [{ line: 6, message: "'run' changes (the image or its arguments)" }],
    steps: deploySteps(),
    changes: CHANGES,
    checks: [
      { appName: 'deploy-agent-1', host: 'sandbox-1', text: 'Will write file /service/deploy-agent/run ...\n' },
      { appName: 'deploy-agent-3', host: 'sandbox-3', text: '' },
    ],
  };
  runnable.set(`preview-${previews}`, result);
  return ok(result);
}

function start(previewId: string): Result {
  const reviewed = runnable.get(previewId);
  if (!reviewed) {
    return refused(409, 'This preview has expired or has already been run; check again');
  }
  const active = runs.find(isActive);
  if (active) {
    return refused(409, `Busy: the rollout '${active.title}' is running. Try again when it is finished`);
  }
  runnable.delete(previewId);
  const run: RolloutRun = {
    runId: `20261222-${String(120000 + runs.length)}-0a1b2c3d`,
    name: reviewed.name,
    title: reviewed.title ?? '',
    yaml: reviewed.yaml,
    commit: HEAD.commit,
    commitMessage: HEAD.shortMessage,
    summary: reviewed.summary,
    status: 'RUNNING',
    startedAt: Date.now(),
    finishedAt: 0,
    steps: deploySteps(),
    changes: reviewed.changes,
  };
  runs = [run, ...runs];
  return ok({ run, now: Date.now() });
}

function finish(run: RolloutRun, status: RolloutRun['status'], message: string): void {
  run.status = status;
  run.message = message;
  run.finishedAt = Date.now();
}

/** One thing happens per poll. */
function advance(run: RolloutRun): void {
  if (run.status !== 'RUNNING') {
    return;
  }
  const step = run.steps.find((it) => it.status === 'PENDING' || it.status === 'RUNNING');
  if (!step) {
    finish(run, 'DONE', '2 updated, 1 skipped');
    return;
  }
  if (step.status === 'PENDING') {
    step.startedAt = Date.now();
    if (step.type === 'PAUSE') {
      step.status = 'PAUSED';
      run.status = 'PAUSED';
    } else {
      step.status = 'RUNNING';
      step.statusText = step.type === 'WAIT' ? '5s left' : 'writing files';
    }
    return;
  }
  step.status = step.effect === 'SKIP' ? 'SKIPPED' : 'DONE';
  step.statusText = step.effect === 'SKIP' ? 'no changes' : step.type === 'WAIT' ? undefined : 'a new process runs';
  step.finishedAt = Date.now();
}

function withRun(runId: string, change: (run: RolloutRun) => Result | undefined): Result {
  const run = runs.find((it) => it.runId === runId);
  if (!run) {
    return refused(404, 'No such run');
  }
  return change(run) ?? ok({ run, now: Date.now() });
}

function continueRun(run: RolloutRun, stepIndex: number): Result | undefined {
  const step = run.steps[stepIndex];
  if (step?.status !== 'PAUSED') {
    return refused(409, 'The run is not at this pause any more');
  }
  step.status = 'DONE';
  step.statusText = 'continued';
  step.finishedAt = Date.now();
  run.status = 'RUNNING';
  return undefined;
}

function stopRun(run: RolloutRun): Result | undefined {
  if (!isActive(run)) {
    return refused(409, 'The run is already finished');
  }
  for (const step of run.steps) {
    if (step.status === 'RUNNING' || step.status === 'PAUSED') {
      step.status = 'FAILED';
      step.statusText = 'Stopped by the user';
    }
  }
  finish(run, 'STOPPED', '1 updated; 2 not touched');
  return undefined;
}

/** `undefined` — not a rollout endpoint. */
export function mockRollout(endpoint: string, body: Record<string, unknown>): Result | undefined {
  const runId = String(body.runId ?? '');
  const name = typeof body.name === 'string' ? body.name : undefined;
  if (endpoint.startsWith('/rollout/status/')) {
    return status(name ?? '');
  }
  switch (endpoint) {
    case '/rollout/list':
      return list();
    case '/rollout/preview':
      return preview(name, typeof body.yaml === 'string' ? body.yaml : undefined);
    case '/rollout/run':
      return start(String(body.previewId ?? ''));
    case '/rollout/run/view':
      return withRun(runId, (run) => {
        advance(run);
        return undefined;
      });
    case '/rollout/run/continue':
      return withRun(runId, (run) => continueRun(run, Number(body.stepIndex)));
    case '/rollout/run/stop':
      return withRun(runId, stopRun);
    case '/rollout/run/resume':
      return ok({ yaml: 'title: "Continue: deploy-agent 1.4.2"\nsteps:\n  - update: deploy-agent-2\n' });
    case '/rollout/runs':
      return ok({ runs: runs.map(summaryOf).filter((run) => run.name === name) });
    default:
      return undefined;
  }
}

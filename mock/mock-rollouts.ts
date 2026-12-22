import type {
  ChangeGroup,
  RolloutPreview,
  RolloutProblem,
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

const SIGNALS: Record<string, string> = {
  HANGUP: 'write files, svc -h',
  RELOAD: 'write files, svc -h (reload)',
  TERMINATE: 'write files, svc -t',
  STOP_START: 'svc -d, write files, svc -u',
};

function secondsOf(duration: string): number {
  const [, minutes = '0', seconds = '0'] = /^(?:(\d+)m)?(?:(\d+)s)?$/.exec(duration) ?? [];
  return Number(minutes) * 60 + Number(seconds);
}

/** A setting of the step itself, else of the head of the file (`tasks` are not looked at). */
function settingOf(name: string, step: string, head: string): string | undefined {
  const pattern = new RegExp(`\\b${name}: *(\\w+)`);
  return (pattern.exec(step) ?? pattern.exec(head))?.[1];
}

/** The steps of this very YAML. */
function stepsOf(yaml: string): RolloutStep[] {
  const lines = yaml.split('\n');
  const starts = lines.flatMap((text, index) => (/^ *- \w+:/.test(text) ? [index] : []));
  const head = lines.slice(0, starts[0] ?? 0).join('\n');
  return starts.map((start, index) => {
    const [, action, value] = /^ *- (\w+): *"?([^"]*)"?$/.exec(lines[start]) ?? [];
    const step = lines.slice(start, starts[index + 1]).join('\n');
    const activate = settingOf('activate', step, head);
    const verify = `runs ${settingOf('stable', step, head)}, within ${settingOf('timeout', step, head) ?? '2m'}`;
    const line = start + 1;
    switch (action) {
      case 'pause':
        return otherStep(line, 'PAUSE', { text: value });
      case 'wait':
        return otherStep(line, 'WAIT', { waitSeconds: secondsOf(value), action: `wait ${value}` });
      case 'stop':
        return appStep(line, value, { type: 'STOP', effect: 'STOP', action: 'svc -d', runChanges: false, changes: 0 });
      case 'start':
        return appStep(line, value, {
          type: 'START',
          effect: 'START',
          action: 'svc -u',
          verify: `a new process ${verify}`,
          runChanges: false,
          changes: 0,
        });
      default:
        // the last host is always up to date
        return value === 'deploy-agent-3'
          ? appStep(line, value, {
              effect: 'SKIP',
              action: 'nothing: no changes',
              note: 'no changes',
              verify: undefined,
              activate,
              runChanges: false,
              changes: 0,
            })
          : appStep(line, value, {
              activate,
              action: SIGNALS[activate ?? ''],
              verify: `${activate === 'RELOAD' ? 'the same process' : 'a new process'} ${verify}`,
            });
    }
  });
}

function problemsOf(yaml: string, steps: RolloutStep[]): RolloutProblem[] {
  const problems: RolloutProblem[] = [];
  if (!/^title: *\S/m.test(yaml)) {
    problems.push({ line: 1, message: "No 'title': add one line that says what is updated and why" });
  }
  for (const step of steps) {
    if (step.appName?.startsWith('biling')) {
      problems.push({ line: step.line, message: `No app '${step.appName}' in apps/; similar: billing-api` });
    } else if (step.type === 'UPDATE' && !SIGNALS[step.activate ?? '']) {
      problems.push({
        line: step.line,
        message: "No 'activate' for this update: HANGUP, TERMINATE, STOP_START or RELOAD",
      });
    }
  }
  return problems;
}

function summaryText(steps: RolloutStep[]): string {
  const count = (effect: RolloutStep['effect'], verb: string) => {
    const size = steps.filter((step) => step.effect === effect).length;
    return size === 0 ? [] : [`${verb} ${size} ${size === 1 ? 'app' : 'apps'}`];
  };
  return [...count('UPDATE', 'update'), ...count('STOP', 'stop'), ...count('START', 'start')].join(', ');
}

/** What the updates of these steps would write. */
function changesOf(steps: RolloutStep[]): ChangeGroup[] {
  const updated = new Set(steps.filter((step) => step.effect === 'UPDATE').map((step) => step.appName));
  return CHANGES.map((group) => ({
    ...group,
    apps: group.apps.filter((app) => updated.has(app.appName)),
    taskApps: updated.size,
  })).filter((group) => group.apps.length > 0);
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

const INTERRUPTED_RUN: RolloutRun = {
  ...PAST_RUN,
  runId: '20261221-180000-4e5f6a7b',
  title: 'Workers of billing',
  status: 'INTERRUPTED',
  message: '1 updated, 1 not touched',
  startedAt: 1_797_876_000_000,
  finishedAt: 1_797_876_060_000,
};

const PAST_RUNS = [INTERRUPTED_RUN, PAST_RUN];

let runs: RolloutRun[] = PAST_RUNS;
let previews = 0;
let runnable = new Map<string, RolloutPreview>();

/** For test isolation. */
export function __resetRollouts(): void {
  runs = PAST_RUNS;
  previews = 0;
  runnable = new Map();
}

function summaryOf(run: RolloutRun): RunSummary {
  const { steps, yaml: _yaml, changes: _changes, commitMessage: _message, ...rest } = run;
  const appsOf = (some: RolloutRun['steps']) => [
    ...new Set(some.map((step) => step.appName).filter((app) => app !== undefined)),
  ];
  const isFinished = (step: RolloutRun['steps'][number]) => step.status === 'DONE' || step.status === 'SKIPPED';
  return { ...rest, apps: appsOf(steps), unfinishedApps: appsOf(steps.filter((step) => !isFinished(step))) };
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
    interrupted: runs.map(summaryOf).filter((run) => !run.name && run.status === 'INTERRUPTED'),
    marksVersion: '1',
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
  const title = /^title: *"?(.*?)"?$/m.exec(yaml)?.[1];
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
  const steps = stepsOf(yaml);
  const problems = problemsOf(yaml, steps);
  if (problems.length > 0) {
    return ok({ ...base, ready: false, summary: '', problems, steps: [], changes: [], checks: [] });
  }
  previews += 1;
  const result: RolloutPreview = {
    ...base,
    previewId: `preview-${previews}`,
    ready: true,
    summary: summaryText(steps),
    problems: [],
    warnings: [{ line: steps[0]?.line ?? 0, message: "'run' changes (the image or its arguments)" }],
    steps,
    changes: changesOf(steps),
    checks: steps
      .filter((step) => step.type === 'UPDATE')
      .map((step) => ({
        appName: step.appName ?? '',
        host: step.host ?? '',
        text: step.effect === 'SKIP' ? '' : 'Will write file /service/deploy-agent/run ...\n',
      })),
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
    steps: structuredClone(reviewed.steps),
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

function resultText(run: RolloutRun): string {
  const updated = run.steps.filter((step) => step.type === 'UPDATE' && step.status === 'DONE').length;
  const skipped = run.steps.filter((step) => step.status === 'SKIPPED').length;
  const untouched = run.steps.filter((step) => step.appName && step.status === 'PENDING').length;
  return [`${updated} updated`, skipped && `${skipped} skipped`, untouched && `${untouched} not touched`]
    .filter(Boolean)
    .join(', ');
}

/** The apps this run has not got to. */
function resumeYaml(run: RolloutRun): string {
  const left = run.steps.filter((step) => step.appName && step.status !== 'DONE' && step.status !== 'SKIPPED');
  const head = `title: "Continue: ${run.title}"\ndefaults: { activate: HANGUP, verify: { stable: 5s } }\nsteps:\n`;
  return left.length === 0
    ? ''
    : head + left.map((step) => `  - ${step.type.toLowerCase()}: ${step.appName}\n`).join('');
}

/** One thing happens per poll. */
function advance(run: RolloutRun): void {
  if (run.status !== 'RUNNING') {
    return;
  }
  const step = run.steps.find((it) => it.status === 'PENDING' || it.status === 'RUNNING');
  if (!step) {
    finish(run, 'DONE', resultText(run));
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
  finish(run, 'STOPPED', resultText(run));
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
      return withRun(runId, (run) => ok({ yaml: resumeYaml(run) }));
    case '/rollout/runs':
      return ok({ runs: runs.map(summaryOf).filter((run) => run.name === name) });
    default:
      return undefined;
  }
}

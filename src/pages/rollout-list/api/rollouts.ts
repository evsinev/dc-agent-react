import { useEffect, useRef } from 'react';
import { errorMessage } from '@/components/error/components/load-error';
import { RequestError } from '@/components/error/models/error-model';
import { clientPost } from '@/libs/client-post';
import useSWR, { type SWRConfiguration } from 'swr';
import * as z from 'zod';

// Fields that are null on the operator are absent in its JSON.

export type RepoHead = {
  commit: string;
  shortMessage: string;
  author: string;
  time: number;
};

export type RunStatus = 'RUNNING' | 'PAUSED' | 'DONE' | 'FAILED' | 'STOPPED' | 'INTERRUPTED';

export type RunSummary = {
  runId: string;
  /** Absent for a one-off run. */
  name?: string;
  title: string;
  commit: string;
  summary: string;
  status: RunStatus;
  message?: string;
  startedAt: number;
  finishedAt: number;
  apps: string[];
  /** Like `update api-1 (api on host-1)`. */
  unfinishedSteps: string[];
};

export type RolloutListItem = {
  name: string;
  /** Absent when the file cannot be read. */
  title?: string;
  apps: string[];
  lastRun?: RunSummary;
};

export type UnfinishedService = {
  runId: string;
  runTitle: string;
  appName: string;
  host: string;
  serviceName: string;
  stopped: boolean;
  pending?: 'RELOAD' | 'RESTART';
};

export type RolloutListResponse = {
  dir: string;
  head: RepoHead;
  rollouts: RolloutListItem[];
  ignoredFiles: string[];
  active?: RunSummary;
  unfinished: UnfinishedService[];
  /** Changes with every note about a stopped service or a pending restart. */
  marksVersion: string;
  /** One-off runs cut by a restart of the operator, whose rest nobody has done since. */
  interrupted: RunSummary[];
};

export type RolloutStatusType =
  | 'INVALID'
  | 'RUNNING'
  | 'STOPPED_BY_ROLLOUT'
  | 'RESTART_PENDING'
  | 'ERROR'
  | 'DRIFT'
  | 'OK';

export type RolloutStatusResponse = {
  status: RolloutStatusType;
  message?: string;
  driftApps: number;
  totalApps: number;
};

export type RolloutProblem = {
  /** 0 — not about a line. */
  line: number;
  message: string;
};

export type StepType = 'UPDATE' | 'STOP' | 'START' | 'PAUSE' | 'WAIT';
export type StepEffect = 'UPDATE' | 'ACTIVATE' | 'WRITE_FILES' | 'STOP' | 'START' | 'SKIP' | 'PAUSE' | 'WAIT';
export type StepStatus = 'PENDING' | 'RUNNING' | 'PAUSED' | 'DONE' | 'SKIPPED' | 'FAILED';

export type RolloutStep = {
  line: number;
  type: StepType;
  effect: StepEffect;
  appName?: string;
  taskName?: string;
  host?: string;
  serviceName?: string;
  action: string;
  verify?: string;
  activate?: string;
  overridden: boolean;
  runChanges: boolean;
  changes: number;
  text?: string;
  waitSeconds: number;
  note?: string;
  status: StepStatus;
  statusText?: string;
  startedAt: number;
  finishedAt: number;
  logLines?: string;
};

export type ChangeGroup = {
  taskName: string;
  type: string;
  path: string;
  attributes: string;
  diff: string[];
  hiddenLines: number;
  runFile: boolean;
  apps: { appName: string; host: string }[];
  /** How many apps of this task are changed at all. */
  taskApps: number;
};

export type RolloutPreview = {
  previewId?: string;
  name?: string;
  title?: string;
  yaml: string;
  head: RepoHead;
  checkedAt: number;
  ready: boolean;
  summary: string;
  needsPull: boolean;
  uncommitted: string[];
  problems: RolloutProblem[];
  warnings: RolloutProblem[];
  steps: RolloutStep[];
  changes: ChangeGroup[];
  checks: { appName: string; host: string; text: string }[];
};

export type RolloutRun = {
  runId: string;
  name?: string;
  title: string;
  yaml: string;
  commit: string;
  commitMessage: string;
  summary: string;
  status: RunStatus;
  message?: string;
  startedAt: number;
  finishedAt: number;
  steps: RolloutStep[];
  changes: ChangeGroup[];
};

export type RolloutRunResponse = {
  run: RolloutRun;
  /** The operator's clock. */
  now: number;
  /** What this run has left stopped or without a restart, as far as the operator knows. */
  unfinished: UnfinishedService[];
};

/** A rollout from git or a one-off YAML. */
export type RolloutSource = { name: string } | { yaml: string };

/**
 * A proxy may answer 200 with a page of its own, e.g. a login form. It is an error like any other,
 * not a run or a list without the fields that polling and pages read.
 */
async function post<T extends object>(url: string, params: object, expected: z.ZodType): Promise<T> {
  const answer = await clientPost<T>({ url, params });
  if (!expected.safeParse(answer).success) {
    throw new RequestError({
      title: 'Not an answer of the operator',
      type: 'Unexpected answer',
      detail: { path: url },
    });
  }
  return answer;
}

// Only what a page cannot be drawn without: the types above say the rest.
const ITEMS = z.array(z.object({}));
const RUN_STATUS = z.enum([
  'RUNNING',
  'PAUSED',
  'DONE',
  'FAILED',
  'STOPPED',
  'INTERRUPTED',
]) satisfies z.ZodType<RunStatus>;
const STEP = z.object({
  type: z.enum(['UPDATE', 'STOP', 'START', 'PAUSE', 'WAIT']) satisfies z.ZodType<RolloutStep['type']>,
  status: z.enum(['PENDING', 'RUNNING', 'PAUSED', 'DONE', 'SKIPPED', 'FAILED']) satisfies z.ZodType<StepStatus>,
  effect: z.enum([
    'UPDATE',
    'ACTIVATE',
    'WRITE_FILES',
    'STOP',
    'START',
    'SKIP',
    'PAUSE',
    'WAIT',
  ]) satisfies z.ZodType<StepEffect>,
});
const CHANGES = z.array(z.object({ path: z.string(), diff: z.array(z.string()), apps: ITEMS }));

const RUN = z.object({
  run: z.object({
    status: RUN_STATUS,
    title: z.string(),
    yaml: z.string(),
    commit: z.string(),
    steps: z.array(STEP),
    changes: CHANGES,
  }),
  unfinished: ITEMS,
});
const PREVIEW = z.object({
  yaml: z.string(),
  head: z.object({ commit: z.string() }),
  steps: z.array(STEP),
  changes: CHANGES,
  problems: ITEMS,
  warnings: ITEMS,
  uncommitted: z.array(z.string()),
  checks: ITEMS,
});
const LIST = z.object({
  head: z.object({ commit: z.string() }).nullish(),
  rollouts: z.array(z.object({ name: z.string(), apps: z.array(z.string()) })),
  unfinished: ITEMS,
  interrupted: z.array(z.object({ unfinishedSteps: z.array(z.string()) })),
  ignoredFiles: z.array(z.string()),
});
const RUNS = z.object({
  runs: z.array(z.object({ runId: z.string(), commit: z.string(), status: RUN_STATUS, apps: z.array(z.string()) })),
});

const POLL_MS = 1000;
const LIST_REFRESH_MS = 5000;

/**
 * SWR stops polling at the first error, and retries are off for the app. What is followed live has to
 * come back by itself: the operator may be restarting, a proxy may be busy.
 */
const FOLLOW: SWRConfiguration = {
  shouldRetryOnError: true,
  onErrorRetry: (error, _key, _config, revalidate, { retryCount }) => {
    if (!isGone(error)) {
      setTimeout(() => revalidate({ retryCount }), LIST_REFRESH_MS);
    }
  },
};

/** The operator has answered and has not done it. Without this nobody knows what a lost request has done. */
export function isRefusal(error: unknown): boolean {
  const status = statusOf(error);
  return status >= 400 && status < 500 && status !== 408;
}

/** Asking again will not help. */
function isGone(error: unknown): boolean {
  return [400, 404].includes(statusOf(error));
}

function statusOf(error: unknown): number {
  return (error instanceof RequestError && error.status) || 0;
}

export function isActive(status: RunStatus): boolean {
  return status === 'RUNNING' || status === 'PAUSED';
}

export function useRolloutList() {
  return useSWR('/rollout/list', (url) => post<RolloutListResponse>(url, {}, LIST), {
    ...FOLLOW,
    refreshInterval: LIST_REFRESH_MS,
  });
}

/** SWR keys of everything the list page shows besides the list itself. */
export function isStatusOrHistory(key: unknown): boolean {
  return (Array.isArray(key) && key[0] === '/rollout/runs') || String(key).startsWith('/rollout/status/');
}

/** What a status depends on and the list can see: another commit, a run, a service stopped or waiting for a restart. */
export function statusVersion(list: RolloutListResponse): string {
  const runs = [list.active, ...list.rollouts.map((rollout) => rollout.lastRun)];
  const last = runs.map((run) => (run ? `${run.runId} ${run.status}` : '')).join();
  return [list.head?.commit, list.marksVersion, last].join('|');
}

/**
 * Asks every agent of the rollout, so it is refreshed only on focus, with a new `version` and while it
 * is running. The version is not a part of the key: SWR never forgets a key.
 */
export function useRolloutStatus(name: string, version: string) {
  const swr = useSWR(
    `/rollout/status/${encodeURIComponent(name)}`,
    (url) => post<RolloutStatusResponse>(url, { name }, z.object({ status: z.string() })),
    { refreshInterval: (data) => (data?.status === 'RUNNING' ? LIST_REFRESH_MS : 0) },
  );
  const { mutate } = swr;
  const asked = useRef(version);
  useEffect(() => {
    if (asked.current !== version) {
      asked.current = version;
      mutate();
    }
  }, [version, mutate]);
  return swr;
}

export function useRolloutRuns(name?: string) {
  return useSWR(['/rollout/runs', name], ([url]) => post<{ runs: RunSummary[] }>(url, { name }, RUNS), {
    ...FOLLOW,
    refreshInterval: LIST_REFRESH_MS,
  });
}

/** Follows the run until it ends. */
export function useRolloutRun(runId: string) {
  return useSWR(['/rollout/run/view', runId], ([url]) => post<RolloutRunResponse>(url, { runId }, RUN), {
    ...FOLLOW,
    refreshInterval: (data) => (!data || isActive(data.run.status) ? POLL_MS : 0),
  });
}

export function previewRollout(source: RolloutSource) {
  return post<RolloutPreview>('/rollout/preview', source, PREVIEW);
}

export function startRollout(previewId: string) {
  return post<RolloutRunResponse>('/rollout/run', { previewId }, RUN);
}

export function continueRollout(runId: string, stepIndex: number) {
  return post<RolloutRunResponse>('/rollout/run/continue', { runId, stepIndex }, RUN);
}

export function stopRollout(runId: string) {
  return post<RolloutRunResponse>('/rollout/run/stop', { runId }, RUN);
}

export function resumeRollout(runId: string) {
  return post<{ yaml: string }>('/rollout/run/resume', { runId }, z.object({ yaml: z.string() }));
}

/** The operator explains its refusals (409, 404, 500) in words; `clientPost` keeps them in `type`. */
export function rolloutErrorMessage(error: unknown): string {
  if (error instanceof RequestError && error.status && error.type && error.type !== 'Request Error') {
    return error.type;
  }
  return errorMessage(error);
}

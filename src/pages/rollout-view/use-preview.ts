import {
  type RolloutPreview,
  type RolloutSource,
  previewRollout,
  startRollout,
} from '@/pages/rollout-list/api/rollouts';
import routing from '@routing';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';

type State = {
  preview?: RolloutPreview;
  /** By the browser's clock: the operator's may differ. */
  receivedAt?: number;
  error?: unknown;
  isLoading: boolean;
  isStarting?: boolean;
  startError?: unknown;
};

/**
 * The preview on the screen and its run. Not SWR on purpose: a cached or silently refreshed plan
 * could be run while the user is still reading another one. It changes only when `source` changes or
 * `check` is called, and the old one is gone as soon as a new check starts.
 *
 * Everything about it is kept here, for the page: tabs forget their state when the user looks at
 * another one, and "it is not known whether it has started" must not be forgotten.
 */
export function usePreview(source: RolloutSource) {
  const [state, setState] = useState<State>({ isLoading: true });
  const lastCall = useRef(0);
  const navigate = useNavigate();
  const key = JSON.stringify(source);

  const check = useCallback(async () => {
    lastCall.current += 1;
    const call = lastCall.current;
    setState({ isLoading: true });
    let next: State;
    try {
      next = { preview: await previewRollout(source), receivedAt: Date.now(), isLoading: false };
    } catch (error) {
      next = { error, isLoading: false };
    }
    if (call === lastCall.current) {
      setState(next);
    }
  }, [key]);

  useEffect(() => {
    check();
    return () => {
      lastCall.current += 1;
    };
  }, [check]);

  async function run() {
    const call = lastCall.current;
    setState((current) => ({ ...current, isStarting: true, startError: undefined }));
    try {
      const { run: started } = await startRollout(state.preview?.previewId ?? '');
      if (call === lastCall.current) {
        navigate(routing.rolloutRun.replace(':runId', started.runId));
      }
    } catch (startError) {
      if (call === lastCall.current) {
        setState((current) => ({ ...current, isStarting: false, startError }));
      }
    }
  }

  return { ...state, check, run };
}

export type PreviewState = ReturnType<typeof usePreview>;

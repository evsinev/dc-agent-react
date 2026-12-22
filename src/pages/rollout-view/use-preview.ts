import { type RolloutPreview, type RolloutSource, previewRollout } from '@/pages/rollout-list/api/rollouts';
import { useCallback, useEffect, useRef, useState } from 'react';

type State = {
  preview?: RolloutPreview;
  /** By the browser's clock: the operator's may differ. */
  receivedAt?: number;
  error?: unknown;
  isLoading: boolean;
};

/**
 * The preview on the screen. Not SWR on purpose: a cached or silently refreshed plan could be run
 * while the user is still reading another one. It changes only when `source` changes or `check` is
 * called, and the old one is gone as soon as a new check starts.
 */
export function usePreview(source?: RolloutSource) {
  const [state, setState] = useState<State>({ isLoading: !!source });
  const lastCall = useRef(0);
  const key = JSON.stringify(source);

  const check = useCallback(async () => {
    lastCall.current += 1;
    const call = lastCall.current;
    if (!source) {
      setState({ isLoading: false });
      return;
    }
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

  return { ...state, check };
}

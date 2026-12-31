import { useCallback, useReducer } from "react";
import type { Place } from "../../types";
import type { useRunHistory } from "./use-run-history";
import type { useRoundAnalytics } from "../../analytics/analytics";
import { elapsedAt, transitionRound } from "./round";
import { scoreRun } from "./run-history";
import { useLeavePause } from "./use-leave-pause";

export function useRound(
  practice: boolean,
  analytics: ReturnType<typeof useRoundAnalytics>,
  history: Pick<ReturnType<typeof useRunHistory>, "record">,
  debug: boolean,
) {
  const [phase, dispatch] = useReducer(transitionRound, { status: "ready" });
  const resetPhase = useCallback(() => dispatch({ type: "reset" }), []);
  const pauseClock = useCallback(
    () => dispatch({ type: "pause", now: performance.now() }),
    [],
  );
  const {
    away,
    clear: clearNotice,
    setting: leaveSetting,
  } = useLeavePause(phase.status, pauseClock);
  function begin() {
    if (phase.status !== "ready" && phase.status !== "paused") return;
    clearNotice();
    analytics.start();
    dispatch({ type: "start", practice, now: performance.now() });
  }
  function pause() {
    clearNotice();
    pauseClock();
  }
  // Supply the post-answer snapshot, including any final guess, in one call.
  // Time, run IDs, storage and analytics stay outside React's replayable reducer.
  function finish({
    modeId,
    regions,
    guessed,
    assisted,
    retry,
    completed,
    record,
  }: {
    modeId: string;
    regions: Place[];
    guessed: Set<string>;
    assisted: Set<string>;
    retry: boolean;
    completed: boolean;
    record: boolean;
  }) {
    if (phase.status === "finished") return;
    const run = scoreRun(
      modeId,
      regions,
      guessed,
      assisted,
      practice ? null : elapsedAt(phase, performance.now()),
      retry,
    );
    if (!debug && record) history.record(run);
    analytics.finish(run, completed);
    dispatch({ type: "finish", run });
  }
  return {
    phase,
    begin,
    pause,
    finish,
    resetPhase,
    paused: phase.status === "paused",
    away,
    leaveSetting,
    started: phase.status !== "ready",
    result: phase.status === "finished" ? phase.run : null,
    toggle: phase.status === "running" ? pause : begin,
  };
}

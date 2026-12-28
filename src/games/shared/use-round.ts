import { useCallback, useReducer } from "react";
import type { GameRegion } from "../../types";
import type { useRunHistory } from "./use-run-history";
import type { useRoundAnalytics } from "../../analytics/analytics";
import { elapsedAt, transitionRound } from "./round";
import { scoreRun } from "./run-history";

export function useRound(
  practice: boolean,
  analytics: ReturnType<typeof useRoundAnalytics>,
  history: Pick<ReturnType<typeof useRunHistory>, "record">,
  debug: boolean,
) {
  const [phase, dispatch] = useReducer(transitionRound, { status: "ready" });
  const resetPhase = useCallback(() => dispatch({ type: "reset" }), []);
  function begin() {
    if (phase.status !== "ready" && phase.status !== "paused") return;
    analytics.start();
    dispatch({ type: "start", practice, now: performance.now() });
  }
  function pause() {
    dispatch({ type: "pause", now: performance.now() });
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
    regions: GameRegion[];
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
    started: phase.status !== "ready",
    result: phase.status === "finished" ? phase.run : null,
    toggle: phase.status === "running" ? pause : begin,
  };
}

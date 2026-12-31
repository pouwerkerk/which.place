import { useCallback, useEffect, useMemo, useState } from "react";
import { useRoundAnalytics } from "../../analytics/analytics";
import { useRound } from "../shared/use-round";
import type { GameProps } from "../../navigation/shell";
import { readSettings, type MapRoute } from "../../navigation/site";
import { useGameDialog } from "../../navigation/use-game-dialog";
import type { GameMode, GameRegion } from "../../types";
import {
  adjacentRemaining,
  initialProgress,
  transitionProgress,
  summarizeProgress,
} from "./progress";
import { useMapSelection, type Selection } from "./use-map-selection";
import { useMapView } from "./use-map-view";

type Confirmation =
  | { action: "finish" | "reset" }
  | { action: "switch"; next: Selection }
  | { action: "reveal"; region: GameRegion };

export type MapGameProps = GameProps & { route: MapRoute };
export function useMapGame(props: MapGameProps) {
  const { route, share, history, debug } = props;
  const [shared] = useState(readSettings);
  const map = useMapSelection(props, shared.practice, reset);
  const { mode, practice, all, regions: gameRegions } = map;
  const [subset, setSubset] = useState<GameRegion[] | null>(null);
  const [progress, setProgress] = useState(initialProgress);
  const { guessed, assisted, focus, feedback } = progress;
  const success = feedback.kind === "correct";
  const [round, setRound] = useState(0);

  useEffect(() => {
    if (!success) return;
    const timer = window.setTimeout(() => {
      setProgress((current) =>
        transitionProgress(current, { type: "expire", feedback }),
      );
    }, 2000);
    return () => window.clearTimeout(timer);
  }, [success, feedback]);

  const regions = subset ?? gameRegions;
  const summary = useMemo(
    () => summarizeProgress(regions, guessed, assisted),
    [regions, guessed, assisted],
  );
  const { remaining } = summary;
  const { drawingRegions, ...renderer } = useMapView(
    shared.view,
    regions,
    mode.listOnly,
  );
  const { view } = renderer;
  const loading = map.loading || drawingRegions;
  const analytics = useRoundAnalytics(
    round,
    {
      game: "map",
      region: mode.id,
      style: view,
      kind: subset ? "retry" : practice ? "practice" : "timed",
    },
    !loading && !!regions.length,
  );
  const {
    phase,
    begin,
    pause,
    toggle: toggleClock,
    resetPhase,
    finish: finishRound,
    result: resultRun,
    paused,
    away,
    leaveSetting,
    started: underway,
  } = useRound(practice, analytics, history, debug);
  const finished = resultRun !== null;
  const started = underway || guessed.size > 0 || assisted.size > 0;
  const disabled = paused || finished || loading || !regions.length;

  const active = started && !finished;
  const { ask, close, dialog } = useGameDialog<Confirmation>(
    props,
    active,
    (route) => route.game !== "maps" || route.mode !== mode,
    (request) => {
      switch (request.action) {
        case "finish":
          return finish();
        case "reset":
          return reset();
        case "switch":
          return switchTo(request.next);
        case "reveal":
          return answer(request.region, true);
      }
    },
    pause,
  );

  function reset(retry: GameRegion[] | null = null) {
    setSubset(retry);
    setProgress(initialProgress());
    close();
    resetPhase();
    setRound((n) => n + 1);
  }

  function finish(final = progress, completed = false) {
    finishRound({
      modeId: mode.id,
      regions,
      guessed: final.guessed,
      assisted: final.assisted,
      retry: subset !== null,
      completed,
      record: started || final.guessed.size > 0 || final.assisted.size > 0,
    });
    close();
  }

  function answer(region: GameRegion, reveal = false) {
    // Leaving the page can pause the round behind an open reveal dialog.
    // Confirming the reveal is an action, so it resumes play.
    if (disabled && !(reveal && paused)) return;
    const next = transitionProgress(progress, {
      type: reveal ? "reveal" : "guess",
      region,
    });
    setProgress(next);
    if (next.feedback.kind === "duplicate") return;
    begin();
    if (!region.optional && remaining.length === 1) finish(next, true);
  }

  const locate = useCallback((region: GameRegion | null) => {
    setProgress((current) =>
      transitionProgress(current, { type: "focus", region }),
    );
  }, []);
  const requestReveal = useCallback(
    (region: GameRegion) => {
      if (disabled || guessed.has(region.id) || assisted.has(region.id))
        locate(region);
      else ask({ action: "reveal", region });
    },
    [disabled, guessed, assisted, locate, ask],
  );

  function switchTo(next: Selection) {
    pause();
    map.select(next);
  }
  function choose(next: Selection) {
    if (active) ask({ action: "switch", next });
    else switchTo(next);
  }
  useEffect(
    () =>
      share({
        practice: practice && !subset,
        view: mode.listOnly ? undefined : view,
      }),
    [share, practice, subset, view, mode, route],
  );

  function browse(direction: "west" | "east") {
    const order =
      view === "list" || mode.listOnly
        ? "alphabetical"
        : mode.id === "world-countries"
          ? 0
          : mode.initialView.lng;
    locate(adjacentRemaining(remaining, focus.region, direction, order));
  }
  function retryMissed() {
    analytics.retry();
    map.startPractice();
    reset(summary.missed);
  }
  function toggleRegion(region: GameRegion) {
    setProgress((current) =>
      transitionProgress(current, { type: "debugToggle", region }),
    );
  }
  const requestFinish = () => ask({ action: "finish" });
  return {
    round,
    practice,
    started,
    loading,
    dialog,
    away,
    leaveSetting,
    phase,
    toggleClock,
    resultRun,
    selected: map.selected,
    change: (mode: GameMode, practice: boolean) => choose({ mode, practice }),
    requestReset: () => (active ? ask({ action: "reset" }) : reset()),
    requestFinish,
    failure: loading ? null : map.failure,
    stage: {
      ...renderer,
      mode,
      areaRegions: mode.id === "world-countries" ? null : gameRegions,
      regions,
      guessed,
      assisted,
      focus,
      onFocus: locate,
      onReveal: requestReveal,
    },
    progress: {
      regions,
      guessed,
      assisted,
      summary,
      finished,
      elapsed: resultRun?.elapsedMs,
      lastAnswer:
        finished && !remaining.length && success ? feedback.message : undefined,
      onReveal: requestFinish,
      onFocus: locate,
      alphabetical: view === "list",
      browse: !disabled && remaining.length ? browse : undefined,
      onRetry: retryMissed,
      toggleRegion: debug ? toggleRegion : undefined,
    },
    answers: {
      round,
      phase,
      started,
      practice,
      loading,
      disabled,
      regions,
      all,
      progress,
      summary,
      revealNoun: mode.revealNoun,
      resume: toggleClock,
      requestFinish,
      requestReveal,
      locateMissing: () => {
        if (remaining.length)
          locate(remaining[Math.floor(Math.random() * remaining.length)]);
      },
      showHint: () =>
        setProgress((current) => transitionProgress(current, { type: "hint" })),
      guess: (region: GameRegion) => answer(region),
      playAgain: () => reset(),
    },
  };
}
export type AnswerPanelProps = ReturnType<typeof useMapGame>["answers"];

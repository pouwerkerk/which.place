import { useCallback, useEffect, useMemo, useState } from "react";
import { useRoundAnalytics } from "../../analytics/analytics";
import { useRound } from "../shared/use-round";
import { afterPaint } from "../../rendering/after-paint";
import type { GameProps } from "../../navigation/shell";
import { flagRoutes, readSettings, type MapRoute } from "../../navigation/site";
import { useGameDialog } from "../../navigation/use-game-dialog";
import type { GameMode, GameRegion } from "../../types";
import {
  adjacentRemaining,
  initialProgress,
  transitionProgress,
  summarizeProgress,
} from "./progress";
import { useMapView } from "./use-map-view";

type Selection = { mode: GameMode; practice: boolean };
type Load =
  { status: "idle" } | { status: "loading" | "failed"; selection: Selection };

type Confirmation =
  | { action: "finish" | "reset" }
  | { action: "switch"; next: Selection | "flags" }
  | { action: "reveal"; region: GameRegion };

export type MapGameProps = GameProps & { route: MapRoute };
export function useMapGame(props: MapGameProps) {
  const { route, navigate, share, history, debug } = props;
  const [shared] = useState(readSettings);
  const [mode, setMode] = useState(route.mode);
  const [load, setLoad] = useState<Load>({
    status: "loading",
    selection: { mode, practice: shared.practice },
  });
  const requested = load.status === "loading" ? load.selection : null;
  const failed = load.status === "failed" ? load.selection : null;
  const [all, setAll] = useState<GameRegion[]>([]);
  const [subset, setSubset] = useState<GameRegion[] | null>(null);
  const [progress, setProgress] = useState(initialProgress);
  const { guessed, assisted, focus, feedback } = progress;
  const success = feedback.kind === "correct";
  const [practice, setPractice] = useState(shared.practice);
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

  const gameRegions = useMemo(
    () =>
      mode.continent ? all.filter((r) => mode.continent === r.continent) : all,
    [all, mode],
  );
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
  const loading = !!requested || drawingRegions;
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
  const reset = useCallback(
    (retry: GameRegion[] | null = null) => {
      setSubset(retry);
      setProgress(initialProgress());
      close();
      resetPhase();
      setRound((n) => n + 1);
    },
    [resetPhase, close],
  );

  useEffect(() => {
    if (!requested) return;
    let cancelled = false;
    const cancel = afterPaint(async () => {
      try {
        // Continent modes share the same atlas and polygon identities.
        const data =
          all.length && requested.mode.loadData === mode.loadData
            ? all
            : (await requested.mode.loadData()).sort((a, b) =>
                a.name.localeCompare(b.name),
              );
        if (cancelled) return;
        setAll(data);
        setMode(requested.mode);
        setPractice(requested.practice);
        reset();
        setLoad({ status: "idle" });
      } catch {
        if (cancelled) return;
        setLoad({ status: "failed", selection: requested });
      }
    });
    return () => {
      cancelled = true;
      cancel();
    };
  }, [requested, reset, all, mode]);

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
    if (disabled) return;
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

  function switchTo(next: Selection | "flags") {
    if (next === "flags") return navigate(flagRoutes[0]);
    pause();
    setLoad({ status: "loading", selection: next });
  }
  function choose(next: Selection | "flags") {
    if (active) ask({ action: "switch", next });
    else switchTo(next);
  }
  // The address follows the map once it has loaded.
  useEffect(() => {
    if (mode !== route.mode) navigate({ game: "maps", mode });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);
  useEffect(() => {
    if (route.mode !== (requested?.mode ?? mode))
      setLoad({ status: "loading", selection: { mode: route.mode, practice } });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route.mode]);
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
    setPractice(true);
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
    phase,
    toggleClock,
    resultRun,
    selected: requested?.mode ?? mode,
    change: (mode: GameMode, practice: boolean) => choose({ mode, practice }),
    chooseFlags: () => choose("flags"),
    requestReset: () => (active ? ask({ action: "reset" }) : reset()),
    requestFinish,
    failure:
      failed && !loading
        ? {
            label: failed.mode.label,
            retry: () => setLoad({ status: "loading", selection: failed }),
            dismiss: regions.length
              ? () => setLoad({ status: "idle" })
              : undefined,
          }
        : null,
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

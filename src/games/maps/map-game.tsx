import { useCallback, useEffect, useMemo, useState } from "react";
import { Compass, Eye, Lightbulb, RotateCcw } from "lucide-react";
import type { GameMode, GameRegion, MapView } from "../../types";
import TopOverlay from "./top-overlay";
import Welcome from "./welcome";
import ProgressCard from "./progress-card";
import RunHistory, { RunComparison } from "../../components/run-history";
import type { Run } from "../shared/run-history";
import { useRoundAnalytics } from "../../analytics/analytics";
import TimerCard, { formatTime } from "../../components/timer-card";
import { useRound } from "../shared/use-round";
import {
  hasHint,
  initialProgress,
  transitionProgress,
} from "./progress";
import GuessOverlay from "./guess-overlay";
import PauseActions from "../../components/pause-actions";
import Modal from "../../components/modal";
import MapStage from "../../rendering/map-stage";
import { useMapKeyboard } from "./use-map-keyboard";
import { afterPaint } from "../../rendering/after-paint";
import type { GameProps } from "../../navigation/shell";
import { describe, flagRoutes, readSettings, type MapRoute } from "../../navigation/site";

const viewKey = "which.place.mapView";

function savedView(): MapView {
  try {
    return localStorage.getItem(viewKey) === "flat" ? "flat" : "globe";
  } catch {
    return "globe";
  }
}

type Selection = { mode: GameMode; practice: boolean };
type Load =
  { status: "idle" } | { status: "loading" | "failed"; selection: Selection };
type Drawing =
  | { status: "drawing" | "unavailable" }
  | { status: "drawn"; regions: GameRegion[] };
type Confirmation =
  | { action: "finish" | "reset" | "flags" | "leave" }
  | { action: "switch"; selection: Selection }
  | { action: "reveal"; region: GameRegion };

export default function MapGame({
  route,
  pending,
  settle,
  navigate,
  share,
  history,
  debug,
}: GameProps & { route: MapRoute }) {
  const { placement, bounds } = useMapKeyboard();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [shared] = useState(readSettings);
  const [mode, setMode] = useState(route.mode);
  const [load, setLoad] = useState<Load>({
    status: "loading",
    selection: { mode, practice: shared.practice },
  });
  const requested = load.status === "loading" ? load.selection : null;
  const failed = load.status === "failed" ? load.selection : null;
  const [all, setAll] = useState<GameRegion[]>([]);
  const [drawing, setDrawing] = useState<Drawing>({ status: "drawing" });
  const onDrawn = useCallback(
    (regions: GameRegion[]) =>
      setDrawing((current) =>
        current.status === "drawn" && current.regions === regions
          ? current
          : { status: "drawn", regions },
      ),
    [],
  );
  const [view, setView] = useState(() => shared.view ?? savedView());
  const [subset, setSubset] = useState<GameRegion[] | null>(null);
  const [progress, setProgress] = useState(initialProgress);
  const { guessed, assisted, focus, feedback } = progress;
  const success = feedback.kind === "correct";
  const hint = hasHint(feedback);
  const [practice, setPractice] = useState(shared.practice);
  const [historyFilter, setHistoryFilter] = useState<Run | "all" | null>(null);
  const [round, setRound] = useState(0);
  const [modal, setModal] = useState<Confirmation | null>(null);
  const [played, setPlayed] = useState(false);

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
  const remaining = useMemo(
    () =>
      regions.filter(
        (r) => !r.optional && !guessed.has(r.id) && !assisted.has(r.id),
      ),
    [regions, guessed, assisted],
  );
  const loading =
    !!requested ||
    (regions.length > 0 &&
      drawing.status !== "unavailable" &&
      (drawing.status !== "drawn" || drawing.regions !== regions));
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

  const reset = useCallback(
    (retry: GameRegion[] | null = null) => {
      setSubset(retry);
      setProgress(initialProgress());
      setModal(null);
      resetPhase();
      setRound((n) => n + 1);
    },
    [resetPhase],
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
    setModal(null);
  }

  function answer(region: GameRegion, reveal = false) {
    if (disabled) return;
    const next = transitionProgress(progress, {
      type: reveal ? "reveal" : "guess",
      region,
    });
    setProgress(next);
    if (reveal) setModal(null);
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
      else setModal({ action: "reveal", region });
    },
    [disabled, guessed, assisted, locate],
  );

  const target = focus.region;
  const known = target && (guessed.has(target.id) || assisted.has(target.id));
  const found = regions.filter((r) => !r.optional && guessed.has(r.id)).length;
  const result = [
    remaining.length === 0 && !assisted.size
      ? "All places found!"
      : `${found} found`,
    assisted.size ? `${assisted.size} revealed` : "",
    practice ? "" : formatTime(resultRun?.elapsedMs ?? 0),
  ]
    .filter(Boolean)
    .join(" · ");
  // The home page's welcome goes when the first round starts, for good.
  useEffect(() => {
    if (started) setPlayed(true);
  }, [started]);
  const noun = mode.revealNoun === "states" ? "state" : "country";
  const prompt = started
    ? ""
    : practice
      ? `Guess a ${noun}. Hints are on.`
      : `Guess a ${noun} to start the clock.`;
  const message = loading
    ? "Loading map…"
    : feedback.kind !== "idle"
      ? feedback.message
      : known
        ? target.name
        : prompt;

  function changeView(next: MapView) {
    if (view === next) return;
    setDrawing({ status: "drawing" });
    setView(next);
    try {
      localStorage.setItem(viewKey, next);
    } catch {
      // The setting still applies to this tab when storage is disabled.
    }
  }

  function change(mode: GameMode, practice: boolean) {
    const selection = { mode, practice };
    if (active) setModal({ action: "switch", selection });
    else setLoad({ status: "loading", selection });
  }
  const active = started && !finished;
  const switchGame = () => navigate(flagRoutes[0]);
  const chooseFlags = () =>
    active ? setModal({ action: "flags" }) : switchGame();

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
  useEffect(() => {
    if (!pending) {
      setModal((current) => (current?.action === "leave" ? null : current));
      return;
    }
    const leaves = pending.game !== "maps" || pending.mode !== mode;
    if (leaves && active) setModal({ action: "leave" });
    else settle(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending]);
  useEffect(
    () => share({ practice: practice && !subset, view }),
    [share, practice, subset, view, route],
  );

  function confirm() {
    if (!modal) return;
    setModal(null);
    switch (modal.action) {
      case "flags":
        return switchGame();
      case "leave":
        pause();
        return settle(true);
      case "finish":
        return finish();
      case "reset":
        return reset();
      case "switch":
        pause();
        return setLoad({ status: "loading", selection: modal.selection });
      case "reveal":
        return answer(modal.region, true);
    }
  }

  return (
    <main
      className="app"
      data-view={view}
      data-loading={loading}
      data-typing={placement}
      style={bounds}
    >
      <TopOverlay
        mode={requested?.mode ?? mode}
        isLoading={loading}
        practice={practice}
        change={change}
        switchGame={chooseFlags}
        open={pickerOpen}
        setOpen={setPickerOpen}
      />
      {route.home && (
        <Welcome
          heading={describe(route).heading}
          mode={requested?.mode ?? mode}
          gone={played || started}
          chooseMap={(next) => change(next, practice)}
          chooseFlags={chooseFlags}
        />
      )}
      <fieldset
        className="game-controls"
        disabled={loading}
        aria-busy={loading}
      >
        <MapStage
          view={view}
          changeView={changeView}
          onUnavailable={() => setDrawing({ status: "unavailable" })}
          mode={mode}
          areaRegions={mode.id === "world-countries" ? null : gameRegions}
          regions={regions}
          onDrawn={onDrawn}
          guessed={guessed}
          assisted={assisted}
          focus={focus}
          onFocus={locate}
          onReveal={requestReveal}
        />
        {failed && !loading && (
          <div className="load-error" role="alert">
            Couldn’t load {failed.mode.label}.
            <button
              onClick={() => setLoad({ status: "loading", selection: failed })}
            >
              Retry
            </button>
            {!!regions.length && (
              <button onClick={() => setLoad({ status: "idle" })}>
                Dismiss
              </button>
            )}
          </div>
        )}
        <aside className="side-overlay">
          {!!regions.length && (
            <TimerCard
              showHistory={() => setHistoryFilter("all")}
              view={view}
              changeView={changeView}
              chooseMap={() => setPickerOpen(true)}
              chooseFlags={chooseFlags}
              phase={phase}
              practice={practice}
              toggle={toggleClock}
              reset={() =>
                started && !finished ? setModal({ action: "reset" }) : reset()
              }
              finish={() => setModal({ action: "finish" })}
            />
          )}
          {!!regions.length && (
            <ProgressCard
              key={round}
              elapsed={resultRun?.elapsedMs}
              lastAnswer={
                finished && !remaining.length && success
                  ? feedback.message
                  : undefined
              }
              comparison={
                resultRun && (
                  <RunComparison
                    run={resultRun}
                    runs={history.runs}
                    temporary={history.temporary}
                    open={() => setHistoryFilter(resultRun)}
                  />
                )
              }
              regions={regions}
              guessed={guessed}
              assisted={assisted}
              remaining={remaining}
              finished={finished}
              onReveal={() => setModal({ action: "finish" })}
              onFocus={locate}
              onRetry={() => {
                analytics.retry();
                setPractice(true);
                reset(regions.filter((r) => !r.optional && !guessed.has(r.id)));
              }}
              toggleRegion={
                debug
                  ? (region) => {
                      setProgress((current) =>
                        transitionProgress(current, {
                          type: "debugToggle",
                          region,
                        }),
                      );
                    }
                  : undefined
              }
            />
          )}
        </aside>
      </fieldset>
      <div className="bottom">
        {!disabled && (practice || (target && !known)) && (
          <div className="place-actions">
            {practice && (!target || known) && remaining.length > 0 && (
              <button
                className="locate"
                aria-label="Locate a missing place"
                onClick={() =>
                  locate(
                    remaining[Math.floor(Math.random() * remaining.length)],
                  )
                }
              >
                <Compass size={16} />
                {placement === "top" ? "Locate" : "Locate a missing place"}
              </button>
            )}
            {target && !known && (
              <>
                <button
                  onClick={() =>
                    setProgress((current) =>
                      transitionProgress(current, { type: "hint" }),
                    )
                  }
                  disabled={hint}
                >
                  <Lightbulb size={16} />
                  First letter
                </button>
                <button onClick={() => requestReveal(target)}>
                  <Eye size={16} />
                  Reveal place
                </button>
              </>
            )}
          </div>
        )}
        <div hidden={!loading && (paused || finished)}>
          <GuessOverlay
            key={round}
            hintLetter={hint ? target?.name[0] : undefined}
            regions={regions}
            all={all}
            disabled={disabled}
            loading={loading}
            success={success}
            message={message}
            onGuess={answer}
          />
        </div>
        {!loading && (paused || finished) && (
          <div className="recap glass">
            {paused ? (
              <>
                <strong>
                  <span>Round </span>paused
                </strong>
                <PauseActions
                  giveUp={() => setModal({ action: "finish" })}
                  resume={toggleClock}
                />
              </>
            ) : (
              <>
                <strong>{result}</strong>
                <button className="primary" onClick={() => reset()}>
                  <RotateCcw size={16} />
                  Play again
                </button>
              </>
            )}
          </div>
        )}
      </div>
      {historyFilter && (
        <RunHistory
          initial={historyFilter === "all" ? undefined : historyFilter}
          runs={history.runs}
          temporary={history.temporary}
          clear={history.clear}
          close={() => setHistoryFilter(null)}
        />
      )}
      {modal && (
        <Modal
          action={
            modal.action === "flags" || modal.action === "leave"
              ? "switch"
              : modal.action
          }
          cancel={() => {
            if (modal.action === "leave") settle(false);
            setModal(null);
          }}
          confirm={confirm}
        />
      )}
    </main>
  );
}

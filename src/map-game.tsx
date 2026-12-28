import { useCallback, useEffect, useMemo, useState } from "react";
import { Compass, Eye, Lightbulb, RotateCcw } from "lucide-react";
import type { GameMode, GameRegion, MapView } from "./types";
import TopOverlay from "./components/top-overlay";
import Welcome from "./components/welcome";
import ProgressCard from "./components/progress-card";
import RunHistory, { RunComparison } from "./components/run-history";
import { scoreRun, type Run } from "./utils/run-history";
import { useRoundAnalytics } from "./utils/analytics";
import TimerCard, {
  type Clock,
  formatTime,
  stop,
} from "./components/timer-card";
import GuessOverlay from "./components/guess-overlay";
import PauseActions from "./components/pause-actions";
import Modal from "./components/modal";
import MapStage from "./components/map-stage";
import { useMapKeyboard } from "./utils/use-map-keyboard";
import { afterPaint } from "./utils/after-paint";
import type { GameProps } from "./shell";
import { describe, flagRoutes, readSettings, type MapRoute } from "./site";

const viewKey = "which.place.mapView";

function savedView(): MapView {
  try {
    return localStorage.getItem(viewKey) === "flat" ? "flat" : "globe";
  } catch {
    return "globe";
  }
}

const initialClock: Clock = { elapsed: 0, started: null };

export default function MapGame({
  route,
  pending,
  settle,
  navigate,
  share,
  history,
  debug,
}: GameProps & { route: MapRoute }) {
  const keyboard = useMapKeyboard();
  const placement = keyboard && (keyboard.height < 360 ? "top" : "bottom");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [shared] = useState(readSettings);
  const [mode, setMode] = useState(route.mode);
  const [requested, requestMode] = useState<typeof mode | null>(mode);
  const [failed, setFailed] = useState<typeof mode | null>(null);
  const [all, setAll] = useState<GameRegion[]>([]);
  const [drawn, setDrawn] = useState<GameRegion[] | null>(null);
  const [mapUnavailable, setMapUnavailable] = useState(false);
  const [view, setView] = useState(() => shared.view ?? savedView());
  const [subset, setSubset] = useState<GameRegion[] | null>(null);
  const [guessed, setGuessed] = useState(new Set<string>());
  const [assisted, setAssisted] = useState(new Set<string>());
  const [clock, setClock] = useState(initialClock);
  const [practice, setPractice] = useState(shared.practice);
  const [resultRun, setResultRun] = useState<Run | null>(null);
  const finished = resultRun !== null;
  const [historyFilter, setHistoryFilter] = useState<Run | "all" | null>(null);
  const [feedback, setFeedback] = useState("");
  const [round, setRound] = useState(0);
  const [focus, setFocus] = useState<{ region: GameRegion | null }>({
    region: null,
  });
  const [modal, setModal] = useState<
    GameRegion | "finish" | "reset" | "switch" | "flags" | "leave" | null
  >(null);
  const [nextGame, setNextGame] = useState<{
    mode: GameMode;
    practice: boolean;
  } | null>(null);
  const [success, setSuccess] = useState(false);
  const [hint, setHint] = useState(false);
  const [played, setPlayed] = useState(false);

  useEffect(() => {
    if (!success) return;
    const timer = window.setTimeout(() => {
      setFeedback("");
      setSuccess(false);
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
  const paused = clock.started === null && clock.elapsed > 0 && !finished;
  const loading =
    !!requested || (!mapUnavailable && regions.length > 0 && drawn !== regions);
  const disabled = paused || finished || loading || !regions.length;
  const analytics = useRoundAnalytics(
    round,
    {
      game: "map",
      region: mode.id,
      style: view,
      kind: subset ? "retry" : practice ? "practice" : "timed",
    },
    !disabled,
  );

  const reset = useCallback((retry: GameRegion[] | null = null) => {
    setSubset(retry);
    setGuessed(new Set());
    setAssisted(new Set());
    setFeedback("");
    setSuccess(false);
    setFocus({ region: null });
    setResultRun(null);
    setModal(null);
    setHint(false);
    setClock(initialClock);
    setRound((n) => n + 1);
  }, []);

  useEffect(() => {
    if (!requested) return;
    let cancelled = false;
    const cancel = afterPaint(async () => {
      try {
        // Continent modes share the same atlas and polygon identities.
        const data =
          all.length && requested.loadData === mode.loadData
            ? all
            : (await requested.loadData()).sort((a, b) =>
                a.name.localeCompare(b.name),
              );
        if (cancelled) return;
        setAll(data);
        setMode(requested);
        if (nextGame) setPractice(nextGame.practice);
        setNextGame(null);
        reset();
        setFailed(null);
        requestMode(null);
      } catch {
        if (cancelled) return;
        setFailed(requested);
        requestMode(null);
      }
    });
    return () => {
      cancelled = true;
      cancel();
    };
  }, [requested, reset, nextGame, all, mode]);

  function finish(
    finalGuesses = guessed,
    finalReveals = assisted,
    completed = false,
  ) {
    if (finished) return;
    const stopped = stop(clock);
    const run = scoreRun(
      mode.id,
      regions,
      finalGuesses,
      finalReveals,
      practice ? null : stopped.elapsed,
      subset !== null,
    );
    if (!debug && (started || finalGuesses.size || finalReveals.size))
      history.record(run);
    analytics.finish(run, completed);
    setClock(stopped);
    setResultRun(run);
    setModal(null);
  }

  function answer(region: GameRegion, reveal = false) {
    if (disabled) return;
    setSuccess(false);
    if (guessed.has(region.id) || assisted.has(region.id)) {
      setFeedback(
        `${region.name} was already ${guessed.has(region.id) ? "found" : "revealed"}.`,
      );
      return;
    }
    analytics.start();
    const updated = new Set(reveal ? assisted : guessed).add(region.id);
    if (reveal) {
      setAssisted(updated);
      setFocus({ region });
      setModal(null);
    } else {
      setGuessed(updated);
      setSuccess(true);
    }
    setHint(false);
    setFeedback(
      reveal
        ? `Revealed ${region.name}.`
        : `${region.name}${region.optional ? " · Bonus" : ""}`,
    );
    // React hasn't committed the final answer yet when a round auto-finishes.
    if (!region.optional && remaining.length === 1)
      finish(reveal ? guessed : updated, reveal ? updated : assisted, true);
    else if (!practice && clock.started === null)
      setClock({ elapsed: 0, started: performance.now() });
  }

  const locate = useCallback((region: GameRegion | null) => {
    setFocus({ region });
    setHint(false);
    setFeedback("");
    setSuccess(false);
  }, []);
  const requestReveal = useCallback(
    (region: GameRegion) => {
      if (disabled || guessed.has(region.id) || assisted.has(region.id))
        locate(region);
      else setModal(region);
    },
    [disabled, guessed, assisted, locate],
  );

  const target = focus.region;
  const known = target && (guessed.has(target.id) || assisted.has(target.id));
  const found = regions.filter((r) => !r.optional && guessed.has(r.id)).length;
  const started =
    clock.started !== null ||
    clock.elapsed > 0 ||
    guessed.size > 0 ||
    assisted.size > 0;
  const result = [
    remaining.length === 0 && !assisted.size
      ? "All places found!"
      : `${found} found`,
    assisted.size ? `${assisted.size} revealed` : "",
    practice ? "" : formatTime(clock.elapsed),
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
    : feedback || (known ? target.name : prompt);
  function toggleClock() {
    if (clock.started === null) analytics.start();
    setClock(
      clock.started === null
        ? { ...clock, started: performance.now() }
        : stop(clock),
    );
  }

  function changeView(next: MapView) {
    if (view === next) return;
    setDrawn(null);
    setMapUnavailable(false);
    setView(next);
    try {
      localStorage.setItem(viewKey, next);
    } catch {
      // The setting still applies to this tab when storage is disabled.
    }
  }

  function change(mode: GameMode, practice: boolean) {
    setNextGame({ mode, practice });
    if (started && !finished) setModal("switch");
    else requestMode(mode);
  }
  const active = started && !finished;
  const switchGame = () => navigate(flagRoutes[0]);
  const chooseFlags = () => (active ? setModal("flags") : switchGame());

  // The address follows the map once it has loaded.
  useEffect(() => {
    if (mode !== route.mode) navigate({ game: "maps", mode });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);
  useEffect(() => {
    if (route.mode !== (requested ?? mode)) requestMode(route.mode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route.mode]);
  useEffect(() => {
    if (!pending) return;
    const leaves = pending.game !== "maps" || pending.mode !== mode;
    if (leaves && active) setModal("leave");
    else settle(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending]);
  useEffect(
    () => share({ practice: practice && !subset, view }),
    [share, practice, subset, view, route],
  );

  function confirm() {
    if (modal === "flags") switchGame();
    else if (modal === "leave") {
      setModal(null);
      setClock(stop(clock));
      settle(true);
    } else if (modal === "finish") finish();
    else if (modal === "reset") reset();
    else if (modal === "switch" && nextGame) {
      setModal(null);
      setClock(stop(clock));
      requestMode(nextGame.mode);
    } else if (modal && typeof modal === "object") answer(modal, true);
  }

  return (
    <main
      className="app"
      data-view={view}
      data-loading={loading}
      data-typing={placement}
      style={keyboard}
    >
      <TopOverlay
        mode={requested ?? mode}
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
          mode={requested ?? mode}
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
          onUnavailable={() => setMapUnavailable(true)}
          mode={mode}
          areaRegions={mode.id === "world-countries" ? null : gameRegions}
          regions={regions}
          onDrawn={setDrawn}
          guessed={guessed}
          assisted={assisted}
          focus={focus}
          onFocus={locate}
          onReveal={requestReveal}
        />
        {failed && !loading && (
          <div className="load-error" role="alert">
            Couldn’t load {failed.label}.
            <button onClick={() => requestMode(failed)}>Retry</button>
            {!!regions.length && (
              <button onClick={() => setFailed(null)}>Dismiss</button>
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
              clock={clock}
              practice={practice}
              finished={finished}
              toggle={toggleClock}
              reset={() => (started && !finished ? setModal("reset") : reset())}
              finish={() => setModal("finish")}
            />
          )}
          {!!regions.length && (
            <ProgressCard
              key={round}
              elapsed={resultRun?.elapsedMs}
              lastAnswer={
                finished && !remaining.length && success ? feedback : undefined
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
              onReveal={() => setModal("finish")}
              onFocus={locate}
              onRetry={() => {
                analytics.retry();
                setPractice(true);
                reset(regions.filter((r) => !r.optional && !guessed.has(r.id)));
              }}
              toggleRegion={
                debug
                  ? (region) => {
                      const next = new Set(guessed);
                      if (next.has(region.id)) next.delete(region.id);
                      else next.add(region.id);
                      setGuessed(next);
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
                  onClick={() => {
                    setHint(true);
                    setSuccess(false);
                    setFeedback(
                      `Starts with ${target.name[0]} · ${target.name.length} characters`,
                    );
                  }}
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
                  giveUp={() => setModal("finish")}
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
            modal === "flags" || modal === "leave"
              ? "switch"
              : typeof modal === "string"
                ? modal
                : "reveal"
          }
          cancel={() => {
            if (modal === "leave") settle(false);
            setModal(null);
            setNextGame(null);
          }}
          confirm={confirm}
        />
      )}
    </main>
  );
}

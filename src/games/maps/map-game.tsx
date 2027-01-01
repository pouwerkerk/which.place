import { useState, useEffect } from "react";
import RunHistory, { RunComparison } from "../../components/run-history";
import type { Run } from "../shared/run-history";
import TimerCard from "../../components/timer-card";
import AwayNotice from "../../components/away-notice";
import Modal from "../../components/modal";
import AnswerList from "./answer-list";
import MapStage from "../../rendering/map-stage";
import { describe, cardRouteFor } from "../../navigation/site";
import { useMapKeyboard } from "./use-map-keyboard";
import TopOverlay from "./top-overlay";
import Welcome from "./welcome";
import ProgressCard from "./progress-card";
import AnswerPanel from "./answer-panel";
import { useMapGame, type MapGameProps } from "./use-map-game";

export default function MapGame(props: MapGameProps) {
  const { route, history } = props;
  const game = useMapGame(props);
  const {
    round,
    loading,
    started,
    practice,
    change,
    failure,
    resultRun,
    dialog,
  } = game;
  const { view, changeView, regions, mode } = game.stage;
  const { placement, bounds } = useMapKeyboard();
  const [historyFilter, setHistoryFilter] = useState<Run | "all" | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [played, setPlayed] = useState(false);
  // The home page's welcome goes when the first round starts, for good.
  useEffect(() => {
    if (started) setPlayed(true);
  }, [started]);
  return (
    <main
      className="app"
      data-view={view}
      data-loading={loading}
      data-typing={placement}
      style={bounds}
    >
      <TopOverlay
        mode={game.selected}
        list={view === "list"}
        isLoading={loading}
        practice={practice}
        change={change}
        switchGame={props.follow}
        open={pickerOpen}
        setOpen={setPickerOpen}
      />
      {route.home && view !== "list" && (
        <Welcome
          heading={describe(route).heading}
          mode={game.selected}
          practice={practice}
          gone={played || started}
          chooseMap={(next) => change(next, practice)}
          follow={props.follow}
        />
      )}
      <fieldset
        className="game-controls"
        disabled={loading}
        aria-busy={loading}
      >
        {view === "list" || mode.listOnly ? (
          <AnswerList
            key={round}
            regions={regions}
            progress={game.answers.progress}
            finished={game.progress.finished}
            paused={game.phase.status === "paused"}
            onFocus={game.stage.onFocus}
            noun={mode.revealNoun}
          />
        ) : (
          <MapStage {...game.stage} mode={mode} view={view} />
        )}
        {failure && (
          <div className="load-error" role="alert">
            Couldn’t load {failure.label}.
            <button onClick={failure.retry}>Retry</button>
            {failure.dismiss && (
              <button onClick={failure.dismiss}>Dismiss</button>
            )}
          </div>
        )}
        <aside className="side-overlay">
          {!!regions.length && (
            <>
              <TimerCard
                showHistory={() => setHistoryFilter("all")}
                view={view}
                changeView={mode.listOnly ? undefined : changeView}
                chooseMap={() => setPickerOpen(true)}
                chooseFlags={() => props.follow(cardRouteFor("flags", mode))}
                chooseCapitals={() =>
                  props.follow(cardRouteFor("capitals", mode))
                }
                phase={game.phase}
                practice={practice}
                leaveSetting={game.leaveSetting}
                toggle={game.toggleClock}
                reset={game.requestReset}
                finish={game.requestFinish}
              />
              <ProgressCard
                key={round}
                {...game.progress}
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
              />
            </>
          )}
        </aside>
      </fieldset>
      <AnswerPanel {...game.answers} compact={placement === "top"} />
      {historyFilter && (
        <RunHistory
          initial={historyFilter === "all" ? undefined : historyFilter}
          runs={history.runs}
          temporary={history.temporary}
          clear={history.clear}
          close={() => setHistoryFilter(null)}
        />
      )}
      {dialog && <Modal {...dialog} />}
      {game.away && <AwayNotice resume={game.toggleClock} />}
    </main>
  );
}

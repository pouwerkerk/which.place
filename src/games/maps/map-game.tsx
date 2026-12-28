import { useState, useEffect } from "react";
import RunHistory, { RunComparison } from "../../components/run-history";
import type { Run } from "../shared/run-history";
import TimerCard from "../../components/timer-card";
import Modal from "../../components/modal";
import MapStage from "../../rendering/map-stage";
import { describe } from "../../navigation/site";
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
    chooseFlags,
    failure,
    resultRun,
    dialog,
  } = game;
  const { view, changeView, regions } = game.stage;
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
          mode={game.selected}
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
        <MapStage {...game.stage} />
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
                changeView={changeView}
                chooseMap={() => setPickerOpen(true)}
                chooseFlags={chooseFlags}
                phase={game.phase}
                practice={practice}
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
    </main>
  );
}

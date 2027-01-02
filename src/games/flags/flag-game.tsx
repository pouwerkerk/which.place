import { useState } from "react";
import AwayNotice from "../../components/away-notice";
import { Brand } from "../../components/brand";
import Modal from "../../components/modal";
import PauseActions from "../../components/pause-actions";
import RunHistory from "../../components/run-history";
import TimerCard from "../../components/timer-card";
import { AdvanceSettings } from "./advance";
import FlagInstructions from "./instructions";
import FlagPicker from "./picker";
import FlagQuestion from "./question";
import FlagResults from "./results";
import FlagToolbar from "./toolbar";
import { useFlagSet, type FlagProps, type RoundProps } from "./use-flag-set";
import { useFlagGame } from "./use-flag-game";
import "./flags.css";

export default function Flags(props: FlagProps) {
  const set = useFlagSet(props);
  return <FlagRound key={set.round.number} {...props} {...set} />;
}

function FlagRound(props: RoundProps) {
  const { round, history, delays } = props;
  const capitals = round.game === "capitals";
  const game = useFlagGame(props);
  const { settings, progress, change, result, dialog } = game;
  const [showHistory, setHistory] = useState(false);
  const openHistory = () => setHistory(true);
  return (
    <main className="app flags" data-capitals={capitals || undefined}>
      <header>
        <Brand
          game={round.game}
          region={round.scope.slug}
          practice={round.practice && !round.retry}
          follow={props.follow}
        />
        <FlagPicker round={round} finished={!!result} change={change} />
      </header>
      <TimerCard
        phase={game.phase}
        practice={settings.practice}
        leaveSetting={game.leaveSetting}
        toggle={game.toggle}
        reset={game.reset}
        finish={game.requestFinish}
        showHistory={openHistory}
        advanceSettings={
          <AdvanceSettings delays={delays} changeDelay={game.setDelay} />
        }
        instructions={<FlagInstructions capitals={capitals} />}
      />
      <section className="flag-board">
        {game.playingBonus ? (
          <div className="flag-toolbar">
            <strong aria-live="polite">
              Bonus · {progress.attempted.length} / {progress.cards.length}{" "}
              attempted
            </strong>
            <button className="secondary" onClick={game.requestFinish}>
              End bonus
            </button>
          </div>
        ) : (
          <FlagToolbar
            settings={settings}
            progress={progress}
            change={change}
          />
        )}
        {game.paused ? (
          <div className="flag-end">
            <h2>Round paused</h2>
            <PauseActions giveUp={game.requestFinish} resume={game.resume} />
          </div>
        ) : result && !game.playingBonus ? (
          <FlagResults
            result={result}
            bonus={game.bonus}
            bonusCount={game.bonusCount}
            playBonus={game.playBonus}
            progress={progress}
            history={history}
            openHistory={openHistory}
            playAgain={game.playAgain}
            retryMissed={game.retryMissed}
          />
        ) : (
          <FlagQuestion scope={settings.scope} question={game.question} />
        )}
      </section>
      {showHistory && (
        <RunHistory
          initial={result ?? undefined}
          runs={history.runs}
          temporary={history.temporary}
          clear={history.clear}
          close={() => setHistory(false)}
        />
      )}
      {dialog && <Modal {...dialog} />}
      {game.away && <AwayNotice resume={game.resume} />}
    </main>
  );
}
